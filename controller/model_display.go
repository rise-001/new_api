package controller

import (
	"strings"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/service"
	"github.com/gin-gonic/gin"
)

const modelDisplayOption = "model_display.config"

// Store the switch and labels together. Validate disabled drafts as well, but
// only publish mappings when explicitly enabled.
func activeModelDisplayNames(raw string) (map[string]string, error) {
	var cfg struct {
		Enabled *bool             `json:"enabled"`
		Mapping map[string]string `json:"mapping"`
	}
	if err := common.UnmarshalJsonStr(raw, &cfg); err != nil || cfg.Enabled == nil || cfg.Mapping == nil {
		return nil, common.NewMessage("Invalid model mapping format")
	}
	for id, name := range cfg.Mapping {
		if id == "" || name == "" || id != strings.TrimSpace(id) || name != strings.TrimSpace(name) {
			return nil, common.NewMessage("Enter a model ID and a display name for each row.")
		}
	}
	if !*cfg.Enabled {
		return nil, nil
	}
	return cfg.Mapping, nil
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
	mapping, err := activeModelDisplayNames(raw)
	if err != nil || len(mapping) == 0 {
		common.ApiSuccess(c, gin.H{})
		return
	}
	// Signed-in users can have historical logs for models no longer listed.
	// Guests should only see mappings for models in their public catalog.
	if c.GetInt("id") > 0 {
		common.ApiSuccess(c, mapping)
		return
	}
	names := make(map[string]string)
	for _, item := range filterPricingByUsableGroups(model.GetPricing(), service.GetUserUsableGroups("")) {
		if name, ok := mapping[item.ModelName]; ok {
			names[item.ModelName] = name
		}
	}
	common.ApiSuccess(c, names)
}
