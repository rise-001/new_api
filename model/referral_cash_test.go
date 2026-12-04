package model

import (
	"maps"
	"os"
	"sync"
	"testing"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/setting/operation_setting"
	"github.com/google/uuid"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestReferralCashPaymentUnits(t *testing.T) {
	for _, tc := range []struct {
		p    ReferralPayment
		want int64
	}{
		{ReferralPayment{"CNY", "99.99", false, true}, 9999},
		{ReferralPayment{"cny", "9999", true, true}, 9999},
		{ReferralPayment{"USD", "100", false, true}, 0},
		{ReferralPayment{"CNY", "100", false, false}, 0},
		{ReferralPayment{"CNY", "0.125", false, true}, 0},
		{ReferralPayment{"CNY", "-100", true, true}, 0},
		{ReferralPayment{"CNY", "0.99", true, true}, 0},
	} {
		assert.Equal(t, tc.want, tc.p.paidCents())
	}
}

func TestReferralCashPayoutLifecycle(t *testing.T) {
	if os.Getenv("REFERRAL_TEST_DSN") != "" {
		db, kind, err := chooseDB("REFERRAL_TEST_DSN", false)
		require.NoError(t, err)
		prev, prevLog, prevKind := DB, LOG_DB, common.MainDatabaseType()
		DB, LOG_DB = db, db
		common.SetDatabaseTypes(kind, kind)
		initCol()
		t.Cleanup(func() {
			DB, LOG_DB = prev, prevLog
			common.SetDatabaseTypes(prevKind, prevKind)
			initCol()
			sqlDB, _ := db.DB()
			_ = sqlDB.Close()
		})
	}
	require.NoError(t, DB.AutoMigrate(&ReferralCommission{}, &ReferralWithdrawal{}, &Option{}))
	oldOptions := common.OptionMap
	common.OptionMap = map[string]string{}
	maps.Copy(common.OptionMap, oldOptions)
	t.Cleanup(func() { common.OptionMap = oldOptions })
	settings := operation_setting.GetPaymentSetting()
	old := *settings
	settings.ComplianceConfirmed = true
	settings.ComplianceTermsVersion = operation_setting.CurrentComplianceTermsVersion
	t.Cleanup(func() { *settings = old })
	inviter := User{Username: "ref" + uuid.NewString()[:10], AffCode: uuid.NewString()[:8], AffQuota: 300000}
	require.NoError(t, DB.Create(&inviter).Error)
	buyer := User{Username: "ref" + uuid.NewString()[:10], AffCode: uuid.NewString()[:8], InviterId: inviter.Id}
	require.NoError(t, DB.Create(&buyer).Error)
	order := TopUp{UserId: buyer.Id, Amount: 2, Money: 20000, PaymentMethod: "alipay", PaymentProvider: PaymentProviderEpay, TradeNo: uuid.NewString(), Status: common.TopUpStatusPending}
	require.NoError(t, order.Insert())
	payment := ReferralPayment{"CNY", "20000.00", false, true}
	for i := range 2 {
		replay, err := RechargeEpay(order.TradeNo, "alipay", "", payment)
		require.NoError(t, err)
		assert.Equal(t, i > 0, replay)
	}
	b, err := GetReferralBalance(DB, inviter.Id, time.Now())
	require.NoError(t, err)
	assert.Equal(t, int64(100000), b.Available)
	app := ReferralWithdrawal{UserID: inviter.Id, Account: "pay@example.com", RealName: "Example", Cents: 40000, RequestID: uuid.NewString()}
	var wg sync.WaitGroup
	var results [2]error
	var applications [2]ReferralWithdrawal
	for i := range 2 {
		applications[i] = app
		applications[i].RequestID = uuid.NewString()
		wg.Go(func() { results[i] = RequestReferralWithdrawal(&applications[i]) })
	}
	wg.Wait()
	winner := 0
	if results[0] != nil {
		winner = 1
	}
	require.NoError(t, results[winner])
	require.Error(t, results[1-winner])
	w := applications[winner]
	retry := app
	retry.RequestID = w.RequestID
	require.NoError(t, RequestReferralWithdrawal(&retry))
	reviewer := buyer.Id
	require.Error(t, ReviewReferralWithdrawal(w.ID, inviter.Id, "processing", ""))
	require.NoError(t, ReviewReferralWithdrawal(w.ID, reviewer, "processing", ""))
	require.Error(t, ReviewReferralWithdrawal(w.ID, reviewer+100, "rejected", ""))
	require.NoError(t, ReviewReferralWithdrawal(w.ID, reviewer, "rejected", ""))
	b, err = GetReferralBalance(DB, inviter.Id, time.Now())
	require.NoError(t, err)
	assert.Equal(t, int64(100000), b.Available)
	assert.Equal(t, ReferralDailyLimit, b.DailyRemaining)
	app.RequestID = uuid.NewString()
	require.NoError(t, RequestReferralWithdrawal(&app))
	require.NoError(t, ReviewReferralWithdrawal(app.ID, reviewer, "processing", ""))
	receipt := time.Now().Format("20060102150405.000000000")
	receipt = receipt[:14] + receipt[15:]
	require.NoError(t, ReviewReferralWithdrawal(app.ID, reviewer, "paid", receipt))
	require.Error(t, ReviewReferralWithdrawal(app.ID, reviewer, "rejected", ""))
	second := ReferralWithdrawal{UserID: inviter.Id, Account: app.Account, RealName: app.RealName, Cents: 10000, RequestID: uuid.NewString()}
	require.NoError(t, RequestReferralWithdrawal(&second))
	require.NoError(t, ReviewReferralWithdrawal(second.ID, reviewer, "processing", ""))
	require.Error(t, ReviewReferralWithdrawal(second.ID, reviewer, "paid", receipt))
	b, err = GetReferralBalance(DB, inviter.Id, time.Now())
	require.NoError(t, err)
	assert.Equal(t, int64(50000), b.Available)
	assert.Zero(t, b.DailyRemaining)

	const rateKey = operation_setting.ReferralCommissionPercentOption
	require.NoError(t, UpdateOption(rateKey, "7.25"))
	for _, invalid := range []string{"-1", "100.01", "0.001", "NaN", ""} {
		require.Error(t, UpdateOption(rateKey, invalid))
	}
	var saved Option
	require.NoError(t, DB.Where(&Option{Key: rateKey}).First(&saved).Error)
	assert.Equal(t, "7.25", saved.Value)
	assert.Equal(t, 7.25, operation_setting.EffectiveReferralPercent())
	for _, percent := range []string{"7.25", "0"} {
		require.NoError(t, UpdateOption(rateKey, percent))
		newOrder := TopUp{UserId: buyer.Id, Amount: 2, Money: 99.99, PaymentMethod: "alipay", PaymentProvider: PaymentProviderEpay, TradeNo: uuid.NewString(), Status: common.TopUpStatusPending}
		require.NoError(t, newOrder.Insert())
		_, err := RechargeEpay(newOrder.TradeNo, "alipay", "", ReferralPayment{"CNY", "99.99", false, true})
		require.NoError(t, err)
		balance, err := GetReferralBalance(DB, inviter.Id, time.Now())
		require.NoError(t, err)
		assert.Equal(t, int64(100724), balance.Earned)
	}
}
