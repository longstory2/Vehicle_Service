import { icons } from "../constants/icon";
import {
  Image,
  Text,
  TextInput,
  View,
  type ImageSourcePropType,
  type TextInputProps,
} from "react-native";

type InputFieldProps = TextInputProps & {
  label?: string;
  icon?: ImageSourcePropType;
  secureTextEntry?: boolean;
  labelStyle?: string;
  containerStyle?: string;
  inputStyle?: string;
  iconStyle?: string;
  className?: string;
};

const InputField = ({
  label,
  icon,
  secureTextEntry = false,
  labelStyle,
  containerStyle,
  inputStyle,
  iconStyle,
  className,
  ...props
}: InputFieldProps) => (
  <View className="my-2 w-full">
    {/* Nhãn */}
    <Text className={`text-lg mb-3 font-jakarta-semibold ${labelStyle}`}>
      {label}
    </Text>

    <View className={`flex flex-row justify-start items-center relative bg-neutral-100 rounded-full border border-neutral-100 focus:border-primary-500  ${containerStyle}`}>
      {icon && (
        <Image source={icon} className={`w-6 h-6 ml-4 ${iconStyle}`} />
      )}
      {/* Ô nhập */}
      <TextInput
        className={`rounded-full p-4 text-[15px] flex-1 text-left font-jakarta ${inputStyle ?? ""}`}
        secureTextEntry={secureTextEntry}
        {...props} />
    </View>
  </View>
);

export const FormInput = ({
  label,
  required = false,
  value,
  onChangeText,
  placeholder,
  multiline = false,
  keyboardType = "default",
  autoCapitalize,
}: {
  label: string;
  required?: boolean;
  value: string;
  onChangeText: (text: string) => void;
  placeholder: string;
  multiline?: boolean;
  keyboardType?: "default" | "phone-pad" | "numeric" | "email-address";
  autoCapitalize?: TextInputProps["autoCapitalize"];
}) => (
  <View className="mb-3">
    {/* Nhãn */}
    <Text className="mb-1.5 text-[16px] text-black font-jakarta-semibold">
      {label}{required && <Text className="text-red-500">*</Text>}
    </Text>
    <TextInput
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor="#929292"
      keyboardType={keyboardType}
      autoCapitalize={autoCapitalize}
      multiline={multiline}
      textAlignVertical={multiline ? "top" : "center"}
      // Ô nhập
      className={`w-full rounded-xl bg-[#f4f4f4] px-4 text-[16px] text-black font-jakarta ${multiline ? "h-28 py-3" : "h-14"}`} />
  </View>
);

// hiển thị tài khoản bên acoout.tsx (CustomerTab)
type AccountFieldProps = {
  label: string;
  value: string;
  onChangeText?: (value: string) => void;
  editable?: boolean;
  keyboardType?: "default" | "phone-pad" | "email-address";
  accessibilityLabel: string;
};

export const AccountField = ({
  label,
  value,
  onChangeText,
  editable = false,
  keyboardType = "default",
  accessibilityLabel,
}: AccountFieldProps) => (
  <View className="mb-2">
    {/* Nhãn */}
    <Text className="mb-1 text-lg text-black font-jakarta-semibold">{label}</Text>
    <View className={`h-12 flex-row items-center rounded-xl px-3 ${editable ? "bg-neutral-100" : "border border-neutral-200 bg-white"}`}>
      <TextInput
        accessibilityLabel={accessibilityLabel}
        className={`flex-1 ${editable ? "text-black" : "text-[#777777]"}`}
        style={{ fontFamily: "PlusJakartaSans-Regular", fontSize: 16, padding: 0 }}
        value={value}
        onChangeText={onChangeText}
        editable={editable}
        keyboardType={keyboardType}
        autoCapitalize="none"
        maxLength={keyboardType === "phone-pad" ? 16 : undefined} />
      {!editable && <Image source={icons.lock} className="ml-2 h-5 w-5 opacity-40" resizeMode="contain" />}
    </View>
  </View>
);
export default InputField;
