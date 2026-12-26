import { useState } from "react";
import { KeyboardAvoidingView, Modal, Pressable, Text, View } from "react-native";
import { useAuth, type Vehicle } from "../context/AuthContext";
import { vehicleTypes } from "../constants/data";
import { confirmAction, showAlert } from "../utils/notify";
import KeyboardScrollView from "./KeyboardScrollView";
import { FormInput } from "./InputField";

// Nút chọn một giá trị
const Chip = ({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) => (
    <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected: active }}
        onPress={onPress}
        className={`rounded-full border px-4 py-2 ${active ? "border-[#1677a8] bg-[#eaf7fc]" : "border-neutral-200 bg-white"}`}>
        <Text className="text-black font-jakarta">{label}</Text>
    </Pressable>
);

const VehicleSection = () => {
    const { user, updateProfile } = useAuth();
    const vehicles = user?.vehicles ?? [];
    const [vehicleType, setVehicleType] = useState<Vehicle["vehicleType"]>("motorcycle");
    const [make, setMake] = useState("");
    const [plate, setPlate] = useState("");
    const [isSaving, setIsSaving] = useState(false);
    const [isFormVisible, setIsFormVisible] = useState(false);

    // Thêm và xóa đều là gửi lại cả danh sách
    const save = async (next: Vehicle[]) => {
        setIsSaving(true);
        try {
            await updateProfile({ vehicles: next });
            return true;
        } catch (error) {
            showAlert("Không lưu được", error instanceof Error ? error.message : "Vui lòng thử lại.");
            return false;
        } finally {
            setIsSaving(false);
        }
    };

    const addVehicle = async () => {
        if (!make.trim()) {
            showAlert("Thiếu thông tin", "Vui lòng nhập hãng xe.");
            return;
        }
        const ok = await save([
            ...vehicles,
            {
                vehicleType,
                make: make.trim(),
                plate: plate.trim().toUpperCase(),
            },
        ]);
        if (ok) {
            setMake("");
            setPlate("");
            setIsFormVisible(false);
        }
    };

    const closeForm = () => {
        if (isSaving) return;
        setIsFormVisible(false);
        setMake("");
        setPlate("");
    };

    return (
        <View className="mt-4 gap-2">
            <Text className="text-lg text-black font-jakarta-semibold">Xe của tôi</Text>

            {vehicles.map((item, index) => (
                <View key={item._id ?? `${item.vehicleType}-${item.make}-${index}`} className="flex-row items-center justify-between rounded-xl bg-neutral-100 p-3">
                    <Text className="text-black font-jakarta">
                        {item.vehicleType === "car" ? "Ô tô" : "Xe máy"} - {item.make}
                        {item.plate ? ` - ${item.plate}` : ""}
                    </Text>
                    <Pressable
                        disabled={isSaving}
                        onPress={() =>
                            confirmAction("Xóa xe", `Xóa ${item.make}?`, "Xóa", () => {
                                void save(vehicles.filter((_, i) => i !== index));
                            })
                        }>
                        <Text className="text-[#b42318] font-jakarta-semibold">Xóa</Text>
                    </Pressable>
                </View>
            ))}

            {vehicles.length < 1 ? (
                <>
                    <Pressable
                        accessibilityRole="button"
                        onPress={() => setIsFormVisible(true)}
                        className="items-center rounded-lg bg-[#a9e1ff] py-3">
                        <Text className="text-black font-jakarta-semibold">Thêm xe</Text>
                    </Pressable>
                    <Modal
                        visible={isFormVisible}
                        transparent
                        animationType="fade"
                        onRequestClose={closeForm}>
                        <KeyboardAvoidingView
                            behavior="padding"
                            className="flex-1 justify-center bg-black/40 px-5 py-8">
                            <View className="w-full rounded-2xl bg-white p-5">
                                <Text className="mb-4 text-center text-xl text-black font-jakarta-bold">
                                    Thêm xe
                                </Text>
                                <KeyboardScrollView fit
                                    keyboardShouldPersistTaps="handled"
                                    showsVerticalScrollIndicator={false}>
                                    <Text className="mb-2 text-base text-black font-jakarta-semibold">
                                        Loại xe
                                    </Text>
                                    <View className="mb-2 flex-row gap-2">
                                        {vehicleTypes.map((item) => (
                                            <Chip
                                                key={item.id}
                                                label={item.label}
                                                active={vehicleType === item.id}
                                                onPress={() => setVehicleType(item.id as Vehicle["vehicleType"])} />
                                        ))}
                                    </View>
                                    <FormInput
                                        label="Hãng xe"
                                        required
                                        value={make}
                                        onChangeText={setMake}
                                        placeholder="Nhập hãng xe" />
                                    <FormInput
                                        label="Biển số xe"
                                        value={plate}
                                        onChangeText={setPlate}
                                        placeholder="Ví dụ: 59A-123.45"
                                        autoCapitalize="characters" />
                                </KeyboardScrollView>
                                <View className="mt-3 flex-row justify-end gap-3">
                                    <Pressable
                                        accessibilityRole="button"
                                        disabled={isSaving}
                                        onPress={closeForm}
                                        className="items-center justify-center rounded-lg bg-neutral-100 px-4 py-3">
                                        <Text className="text-black font-jakarta-medium">Hủy</Text>
                                    </Pressable>
                                    <Pressable
                                        accessibilityRole="button"
                                        disabled={isSaving}
                                        onPress={addVehicle}
                                        className={`items-center justify-center rounded-lg bg-[#a9e1ff] px-4 py-3 ${isSaving ? "opacity-50" : ""}`}>
                                        <Text className="text-black font-jakarta-semibold">
                                            {isSaving ? "Đang lưu..." : "Lưu xe"}
                                        </Text>
                                    </Pressable>
                                </View>
                            </View>
                        </KeyboardAvoidingView>
                    </Modal>
                </>
            ) : null}
        </View>
    );
};

export default VehicleSection;