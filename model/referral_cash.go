package model

import (
	"errors"
	"net/mail"
	"regexp"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/setting/operation_setting"
	"github.com/google/uuid"
	"github.com/shopspring/decimal"
	"gorm.io/gorm"
)

const ReferralDailyLimit int64 = 50000

type ReferralCommission struct {
	ID        int `gorm:"primaryKey"`
	TopUpID   int `gorm:"uniqueIndex;not null"`
	InviterID int `gorm:"index;not null"`
	PaidCents int64
	Cents     int64
	CreatedAt int64
}

type ReferralWithdrawal struct {
	ID         int     `json:"id"`
	UserID     int     `json:"user_id" gorm:"index:idx_withdraw_user_created,priority:1;uniqueIndex:idx_withdraw_request,priority:1"`
	RequestID  string  `json:"-" gorm:"type:varchar(36);uniqueIndex:idx_withdraw_request,priority:2"`
	Cents      int64   `json:"cents"`
	Account    string  `json:"account,omitempty" gorm:"type:varchar(254)"`
	RealName   string  `json:"real_name,omitempty" gorm:"type:varchar(100)"`
	Status     string  `json:"status" gorm:"type:varchar(16);index"`
	ReviewerID int     `json:"reviewer_id"`
	Receipt    *string `json:"receipt,omitempty" gorm:"type:varchar(64);uniqueIndex"`
	CreatedAt  int64   `json:"created_at" gorm:"index:idx_withdraw_user_created,priority:2"`
	UpdatedAt  int64   `json:"updated_at"`
}

// Only signed live payment notifications supply these facts. Missing currency,
// sandbox transactions and credited wallet units cannot create cash rewards.
type ReferralPayment struct {
	Currency, Amount string
	MinorUnits, Live bool
}

var cashAmountPattern = regexp.MustCompile(`^[0-9]{1,14}([.][0-9]{1,2})?$`)

func (p ReferralPayment) paidCents() int64 {
	if !p.Live || !strings.EqualFold(p.Currency, "CNY") || !cashAmountPattern.MatchString(p.Amount) {
		return 0
	}
	amount, err := decimal.NewFromString(p.Amount)
	if err != nil {
		return 0
	}
	if !p.MinorUnits {
		amount = amount.Shift(2)
	}
	if !amount.IsInteger() || amount.GreaterThan(decimal.NewFromInt(common.MaxWalletQuota)) {
		return 0
	}
	return amount.IntPart()
}

func (p ReferralPayment) credit(tx *gorm.DB, order *TopUp) error {
	cents := p.paidCents()
	rate := decimal.NewFromFloat(operation_setting.EffectiveReferralPercent()).Shift(-2)
	reward := decimal.NewFromInt(cents).Mul(rate).IntPart()
	if reward == 0 {
		return nil
	}
	var buyer User
	if err := tx.Select("inviter_id").First(&buyer, order.UserId).Error; err != nil {
		return err
	}
	if buyer.InviterId <= 0 || buyer.InviterId == order.UserId {
		return nil
	}
	return tx.Create(&ReferralCommission{TopUpID: order.Id, InviterID: buyer.InviterId, PaidCents: cents, Cents: reward}).Error
}

type ReferralBalance struct {
	Earned         int64 `json:"earned"`
	Available      int64 `json:"available"`
	DailyRemaining int64 `json:"daily_remaining"`
}

func GetReferralBalance(tx *gorm.DB, userID int, now time.Time) (ReferralBalance, error) {
	local := now.In(time.FixedZone("CST", 8*3600))
	start := time.Date(local.Year(), local.Month(), local.Day(), 0, 0, 0, 0, local.Location()).Unix()
	var b ReferralBalance
	var spent struct{ Total, Today int64 }
	if err := tx.Model(&ReferralCommission{}).Where("inviter_id = ?", userID).Select("COALESCE(SUM(cents),0)").Scan(&b.Earned).Error; err != nil {
		return b, err
	}
	err := tx.Model(&ReferralWithdrawal{}).Where("user_id = ? AND status <> ?", userID, "rejected").Select("COALESCE(SUM(cents),0) AS total, COALESCE(SUM(CASE WHEN created_at >= ? THEN cents ELSE 0 END),0) AS today", start).Scan(&spent).Error
	b.Available = b.Earned - spent.Total
	b.DailyRemaining = max(0, ReferralDailyLimit-spent.Today)
	return b, err
}

var alipayPhone = regexp.MustCompile(`^1[0-9]{10}$`)
var alipayReceipt = regexp.MustCompile(`^[0-9]{12,64}$`)

func RequestReferralWithdrawal(w *ReferralWithdrawal) error {
	w.Account = strings.TrimSpace(w.Account)
	w.RealName = strings.TrimSpace(w.RealName)
	email, err := mail.ParseAddress(w.Account)
	validAccount := alipayPhone.MatchString(w.Account) || (err == nil && email.Address == w.Account)
	if _, err := uuid.Parse(w.RequestID); err != nil || len(w.RequestID) != 36 || !validAccount || len(w.Account) > 254 || w.RealName == "" || utf8.RuneCountInString(w.RealName) > 100 || strings.IndexFunc(w.RealName, unicode.IsControl) >= 0 || w.Cents <= 0 || w.Cents > ReferralDailyLimit {
		return common.NewMessage("Invalid withdrawal details")
	}
	return DB.Transaction(func(tx *gorm.DB) error {
		var user User
		if err := lockForUpdate(tx).Select("id").First(&user, w.UserID).Error; err != nil {
			return err
		}
		var previous ReferralWithdrawal
		err := tx.Where("user_id = ? AND request_id = ?", w.UserID, w.RequestID).First(&previous).Error
		if err == nil {
			if previous.Cents != w.Cents || previous.Account != w.Account || previous.RealName != w.RealName {
				return common.NewMessage("Invalid withdrawal details")
			}
			return nil
		}
		if !errors.Is(err, gorm.ErrRecordNotFound) {
			return err
		}
		now := time.Now()
		b, err := GetReferralBalance(tx, w.UserID, now)
		if err != nil {
			return err
		}
		if w.Cents > min(b.Available, b.DailyRemaining) {
			return common.NewMessage("Withdrawal exceeds available balance or daily limit")
		}
		w.CreatedAt = now.Unix()
		w.Status = "pending"
		return tx.Create(w).Error
	})
}

func ReviewReferralWithdrawal(id, reviewer int, action, receipt string) error {
	return DB.Transaction(func(tx *gorm.DB) error {
		var w ReferralWithdrawal
		if err := lockForUpdate(tx).First(&w, id).Error; err != nil {
			return err
		}
		if reviewer == w.UserID {
			return common.NewMessage("You cannot review your own withdrawal")
		}
		updates := map[string]any{"status": action, "reviewer_id": reviewer}
		switch action {
		case "processing":
			if w.Status != "pending" {
				return common.NewMessage("Withdrawal status has changed")
			}
		case "paid", "rejected":
			if w.Status != "processing" || w.ReviewerID != reviewer {
				return common.NewMessage("Withdrawal status has changed")
			}
			if action == "paid" {
				if !alipayReceipt.MatchString(receipt) {
					return common.NewMessage("Invalid Alipay transaction number")
				}
				updates["receipt"] = receipt
			}
		default:
			return common.NewMessage("Invalid parameters")
		}
		result := tx.Model(&w).Where("status = ?", w.Status).Updates(updates)
		if result.Error != nil {
			return result.Error
		}
		if result.RowsAffected != 1 {
			return common.NewMessage("Withdrawal status has changed")
		}
		return nil
	})
}
