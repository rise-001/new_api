package controller

import (
	"errors"
	"strconv"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/setting/operation_setting"
	"github.com/gin-gonic/gin"
)

func referralCashError(c *gin.Context, err error) {
	var message *common.Message
	if errors.As(err, &message) {
		common.ApiError(c, err)
		return
	}
	common.ApiErrorT(c, "Could not process referral payout")
}

func ReferralWallet(c *gin.Context) {
	id := c.GetInt("id")
	balance, err := model.GetReferralBalance(model.DB, id, time.Now())
	if err != nil {
		referralCashError(c, err)
		return
	}
	var rows []model.ReferralWithdrawal
	if err := model.DB.Select("id", "cents", "status", "created_at", "receipt").Where("user_id = ?", id).Order("id DESC").Limit(30).Find(&rows).Error; err != nil {
		referralCashError(c, err)
		return
	}
	common.ApiSuccess(c, gin.H{"balance": balance, "rows": rows, "percent": operation_setting.EffectiveReferralPercent()})
}

func RequestReferralCash(c *gin.Context) {
	if !requirePaymentCompliance(c) {
		return
	}
	var req struct {
		Account   string `json:"account"`
		RealName  string `json:"real_name"`
		Cents     int64  `json:"cents"`
		RequestID string `json:"request_id"`
	}
	if err := common.DecodeJson(c.Request.Body, &req); err != nil {
		common.ApiErrorT(c, "Invalid parameters")
		return
	}
	err := model.RequestReferralWithdrawal(&model.ReferralWithdrawal{UserID: c.GetInt("id"), Account: req.Account, RealName: req.RealName, Cents: req.Cents, RequestID: req.RequestID})
	if err != nil {
		referralCashError(c, err)
		return
	}
	common.ApiSuccess(c, nil)
}

func ReferralPayoutQueue(c *gin.Context) {
	page := common.GetPageQuery(c)
	var rows []model.ReferralWithdrawal
	query := model.DB.Model(&model.ReferralWithdrawal{}).Where("status IN ?", []string{"processing", "pending"})
	if err := query.Order("id ASC").Offset(page.GetStartIdx()).Limit(page.GetPageSize()).Find(&rows).Error; err != nil {
		referralCashError(c, err)
		return
	}
	for i := range rows {
		if rows[i].ReviewerID != c.GetInt("id") || rows[i].Status != "processing" {
			rows[i].Account = ""
			rows[i].RealName = ""
		}
	}
	common.ApiSuccess(c, rows)
}

func ReviewReferralCash(c *gin.Context) {
	if !requirePaymentCompliance(c) {
		return
	}
	id, err := strconv.Atoi(c.Param("id"))
	var req struct {
		Status  string `json:"status"`
		Receipt string `json:"receipt"`
	}
	if err != nil || id <= 0 || common.DecodeJson(c.Request.Body, &req) != nil {
		common.ApiErrorT(c, "Invalid parameters")
		return
	}
	if err := model.ReviewReferralWithdrawal(id, c.GetInt("id"), req.Status, req.Receipt); err != nil {
		referralCashError(c, err)
		return
	}
	common.ApiSuccess(c, nil)
}
