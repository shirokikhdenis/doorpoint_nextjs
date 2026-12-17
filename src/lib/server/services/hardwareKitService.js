const storefrontSettingsRepository = require("../repositories/storefrontSettingsRepository");
const { loadHardwareKitByHandleId } = require("../domain/fittingsRelated");

const getHardwareKit = async (handleId) => {
  const kit = await loadHardwareKitByHandleId(handleId);
  if (!kit) return null;
  const settings = await storefrontSettingsRepository.getStorefrontSettings();
  return {
    enabled: settings.hardwareKitEnabled === true,
    butterflyHingesPerDoor: settings.butterflyHingesPerDoor,
    hiddenHingesPerDoor: settings.hiddenHingesPerDoor,
    ...kit,
  };
};

module.exports = { getHardwareKit };
