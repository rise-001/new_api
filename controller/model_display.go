package controller

import (
	"net/http"
	"regexp"
	"strings"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/service"
	"github.com/gin-gonic/gin"
)

const modelDisplayOption = "model_display.config"

// Display icons use registry names (e.g. Qwen.Color), never arbitrary props.
var displayIconKey = regexp.MustCompile(`^[A-Za-z0-9_-]+(\.Color)?$`)

type modelAppearance struct {
	Vendor string `json:"vendor,omitempty"`
	Icon   string `json:"icon,omitempty"`
}

type modelDisplayConfig struct {
	Enabled    *bool                      `json:"enabled"`
	Mapping    map[string]string          `json:"mapping"`
	Appearance map[string]modelAppearance `json:"appearance,omitempty"`
}

// Store the switch and labels together. Validate disabled drafts as well, but
// only publish mappings when explicitly enabled.
func activeModelDisplayNames(raw string) (*modelDisplayConfig, error) {
	var cfg modelDisplayConfig
	if err := common.UnmarshalJsonStr(raw, &cfg); err != nil || cfg.Enabled == nil || cfg.Mapping == nil {
		return nil, common.NewMessage("Invalid model mapping format")
	}
	for id, name := range cfg.Mapping {
		if id == "" || name == "" || id != strings.TrimSpace(id) || name != strings.TrimSpace(name) {
			return nil, common.NewMessage("Enter a model ID and a display name for each row.")
		}
	}
	for id, appearance := range cfg.Appearance {
		if _, ok := cfg.Mapping[id]; !ok || appearance.Vendor != strings.TrimSpace(appearance.Vendor) {
			return nil, common.NewMessage("Invalid model mapping format")
		}
		if appearance.Icon != "" && !displayIconKey.MatchString(appearance.Icon) {
			return nil, common.NewMessage("Select an icon from the list.")
		}
	}
	if !*cfg.Enabled || len(cfg.Mapping) == 0 {
		return nil, nil
	}
	return &cfg, nil
}

func GetModelDisplayNames(c *gin.Context) {
	c.Header("Cache-Control", "private, no-store")
	common.OptionMapRWMutex.RLock()
	raw := common.OptionMap[modelDisplayOption]
	common.OptionMapRWMutex.RUnlock()

	if raw == "" {
		common.ApiSuccess(c, gin.H{})
		return
	}
	cfg, err := activeModelDisplayNames(raw)
	if err != nil || cfg == nil {
		common.ApiSuccess(c, gin.H{})
		return
	}
	// Signed-in users can have historical logs for models no longer listed.
	// Guests should only see mappings for models in their public catalog.
	if c.GetInt("id") == 0 {
		names := make(map[string]string)
		for _, item := range filterPricingByUsableGroups(model.GetPricing(), service.GetUserUsableGroups("")) {
			if name, ok := cfg.Mapping[item.ModelName]; ok {
				names[item.ModelName] = name
			}
		}
		cfg.Mapping = names
		for id := range cfg.Appearance {
			if _, ok := names[id]; !ok {
				delete(cfg.Appearance, id)
			}
		}
	}
	if len(cfg.Appearance) == 0 {
		common.ApiSuccess(c, cfg.Mapping)
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"success": true, "message": "", "data": cfg.Mapping, "appearance": cfg.Appearance,
	})
}
