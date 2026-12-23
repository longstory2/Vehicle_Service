import { Text, View } from "react-native";

type UserAvatarProps = {
    fullName: string;
    size: number;
};

const UserAvatar = ({ fullName, size }: UserAvatarProps) => {
    const nameParts = fullName.trim().split(/\s+/).filter(Boolean);
    const initial = nameParts[nameParts.length - 1]?.[0]?.toLocaleUpperCase("vi-VN") ?? "?";

    return (
        <View
            accessible
            accessibilityRole="image"
            accessibilityLabel={`Ảnh đại diện ${fullName}`}
            className="items-center justify-center rounded-full bg-[#e2e8f0]"
            style={{ width: size, height: size }}>
            <Text
                className="font-jakarta-bold"
                style={{
                    color: "rgba(0, 0, 0, 0.87)",
                    fontSize: Math.round(size * 0.38),
                    lineHeight: Math.round(size * 0.5),
                    textAlign: "center",
                    textAlignVertical: "center",
                    includeFontPadding: false,
                }}>
                {initial}
            </Text>
        </View>
    );
};

export default UserAvatar;
