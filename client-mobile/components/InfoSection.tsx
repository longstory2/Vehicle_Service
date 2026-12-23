import { Image, ImageSourcePropType, Text, View } from "react-native";

export type InfoRow = {
    label: string;
    value: string;
};

type InfoSectionProps = {
    title: string;
    rows: InfoRow[];
    icon?: ImageSourcePropType;
};

const InfoSection = ({ title, rows, icon }: InfoSectionProps) => {
    return (
        <View className="pb-3">
            {/* Dòng tiêu đề: hiển thị biểu tượng và tiêu đề theo cùng khoảng cách ở mọi màn hình. */}
            <View className="mb-2 flex-row items-center gap-2">
                {icon ? <Image source={icon} className="h-6 w-6" resizeMode="contain" /> : null}
                <Text className="text-lg font-jakarta-bold text-[#111111]">{title}</Text>
            </View>
            {rows.map((row) => (
                // Mỗi dòng tự mở chiều cao theo nội dung để mô tả dài không bị cắt.
                <View key={row.label} className="min-h-[30px] flex-row items-start justify-between gap-3 py-1">
                    <Text className="flex-1 text-[15px] leading-5 font-jakarta-bold text-[#858585]">{row.label}</Text>
                    <Text className="flex-[1.25] text-right text-[15px] leading-5 font-jakarta-semibold text-[#111111]">
                        {row.value}
                    </Text>
                </View>
            ))}
        </View>
    );
};

export default InfoSection;
