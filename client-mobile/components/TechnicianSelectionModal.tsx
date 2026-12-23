// Hộp chọn kỹ thuật viên (dùng ở màn đặt lịch)
import { ActivityIndicator, Image, Modal, Pressable, ScrollView, Text, View } from "react-native";
import { icons } from "../constants/icon";
import type { useBooking } from "../utils/useBooking";

type TechnicianSelectionModalProps = {
    visible: boolean;
    candidates: ReturnType<typeof useBooking>["technicianCandidates"];
    selectedTechnicianId: string | null;
    isSubmitting: boolean;
    isReselection: boolean;
    onClose: () => void;
    onSelect: (technicianId: string) => void;
    onConfirm: () => void;
};

// Hộp chọn kỹ thuật viên: điểm đánh giá, khoảng cách, chọn và xác nhận.
// Khi chọn lại (isReselection) thì ẩn nút đóng.
const TechnicianSelectionModal = ({
    visible,
    candidates,
    selectedTechnicianId,
    isSubmitting,
    isReselection,
    onClose,
    onSelect,
    onConfirm,
}: TechnicianSelectionModalProps) => (
    <Modal
        visible={visible}
        transparent
        animationType="slide"
        onRequestClose={onClose}>
        <View className="flex-1 justify-end bg-black/40">
            <View className="max-h-[85%] rounded-t-[28px] bg-white px-5 pb-8 pt-5">
                <View className="mb-4 flex-row items-center justify-between">
                    <View className="flex-1 pr-3">
                        <Text className="text-xl font-jakarta-bold text-[#111111]">
                            {isReselection ? "Chọn kỹ thuật viên khác" : "Chọn kỹ thuật viên"}
                        </Text>
                        <Text className="mt-1 text-sm text-[#666666] font-jakarta">
                            {isReselection
                                ? `${candidates.length} kỹ thuật viên còn lại trong danh sách`
                                : "5 kỹ thuật viên phù hợp nhất theo điểm"}
                        </Text>
                    </View>
                    {!isReselection ? (
                        <Pressable
                            accessibilityRole="button"
                            accessibilityLabel="Đóng danh sách kỹ thuật viên"
                            onPress={onClose}
                            disabled={isSubmitting}
                            className="h-10 w-10 items-center justify-center rounded-full bg-neutral-100">
                            <Image source={icons.close} className="h-5 w-5" resizeMode="contain" />
                        </Pressable>
                    ) : null}
                </View>

                <ScrollView
                    keyboardShouldPersistTaps="handled"
                    showsVerticalScrollIndicator={false}
                    className="shrink">
                    {candidates.map((candidate, index) => (
                        <Pressable
                            key={candidate.technicianId}
                            accessibilityRole="radio"
                            accessibilityState={{
                                checked: selectedTechnicianId === candidate.technicianId,
                            }}
                            onPress={() => onSelect(candidate.technicianId)}
                            className={`mb-3 rounded-2xl border p-4 ${selectedTechnicianId === candidate.technicianId
                                ? "border-[#16835d] bg-[#eaf7f0]"
                                : "border-[#e3e8ed] bg-[#f9fbfc]"
                                }`}>
                            <View className="flex-row items-start justify-between">
                                <View className="flex-1 pr-3">
                                    <Text className="text-base font-jakarta-bold text-[#111111]">
                                        {index + 1}. {candidate.fullName}
                                    </Text>
                                    <Text className="mt-1 text-sm text-[#555555] font-jakarta">
                                        {candidate.ratingAvg !== null
                                            ? `★ ${candidate.ratingAvg.toFixed(1)} (${candidate.ratingCount} đánh giá)`
                                            : "Chưa có đánh giá"}
                                        {" · "}{candidate.distanceKm.toFixed(1)} km
                                    </Text>
                                </View>
                            </View>
                            {selectedTechnicianId === candidate.technicianId ? (
                                <Text className="mt-2 text-sm font-jakarta-semibold text-[#16835d]">
                                    ✓ Đã chọn
                                </Text>
                            ) : null}
                        </Pressable>
                    ))}
                </ScrollView>
                <Pressable
                    accessibilityRole="button"
                    disabled={isSubmitting || !selectedTechnicianId}
                    onPress={onConfirm}
                    className={`mt-2 min-h-12 items-center justify-center rounded-xl bg-[#a9dfff] ${isSubmitting || !selectedTechnicianId ? "opacity-50" : ""
                        }`}>
                    {isSubmitting ? (
                        <ActivityIndicator color="#16835d" />
                    ) : (
                        <Text className="font-jakarta-bold text-[#111111]">
                            {selectedTechnicianId
                                ? "Xác nhận kỹ thuật viên"
                                : "Chọn kỹ thuật viên để tiếp tục"}
                        </Text>
                    )}
                </Pressable>
            </View>
        </View>
    </Modal>
);

export default TechnicianSelectionModal;
