// const { getDefaultConfig } = require("expo/metro-config");
// const { withNativewind } = require("nativewind/metro");

// /** @type {import('expo/metro-config').MetroConfig} */
// const config = getDefaultConfig(__dirname);

// module.exports = withNativewind(config);
const { getDefaultConfig } = require("expo/metro-config");
const { withNativewind } = require("nativewind/metro");

const config = withNativewind(getDefaultConfig(__dirname));

const nativewindResolver = config.resolver.resolveRequest;

config.resolver.resolveRequest = (context, moduleName, platform) => {
    // Cho expo-asset dùng react-native thật để có AssetRegistry
    if (
        moduleName === "react-native" &&
        platform !== "web" &&
        /[\\/]node_modules[\\/]expo-asset[\\/]/.test(context.originModulePath)
    ) {
        return context.resolveRequest(context, moduleName, platform);
    }

    return (nativewindResolver ?? context.resolveRequest)(context, moduleName, platform);
};

module.exports = config;