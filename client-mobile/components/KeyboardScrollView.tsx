// ScrollView né bàn phím (iOS + Android): chừa chỗ cho bàn phím và cuộn ô đang nhập lên
import { useEffect, useRef, useState, type ComponentRef } from "react";
import { Keyboard, ScrollView, TextInput, View, type ScrollViewProps } from "react-native";

type Props = ScrollViewProps & {
    className?: string;
    contentContainerClassName?: string;
    fit?: boolean; // true: cao theo nội dung (dùng trong hộp thoại)
};

const KeyboardScrollView = ({ fit = false, onScroll, children, ...props }: Props) => {
    const wrapper = useRef<ComponentRef<typeof View>>(null);
    const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
    const offset = useRef(0);
    const [overlap, setOverlap] = useState(0); // phần bị bàn phím che

    useEffect(() => {
        let timer: ReturnType<typeof setTimeout>;
        const show = Keyboard.addListener("keyboardDidShow", (event) => {
            const keyboardTop = event.endCoordinates.screenY;
            // Hộp thoại (fit) đã được KeyboardAvoidingView bên ngoài đẩy lên → không chèn đệm nữa
            if (!fit) {
                wrapper.current?.measureInWindow((x, y, width, height) => {
                    setOverlap(Math.max(0, y + height - keyboardTop));
                });
            }
            // Chờ giao diện co lại xong rồi mới cuộn ô đang nhập vào vùng nhìn thấy
            timer = setTimeout(() => {
                wrapper.current?.measureInWindow((wx, wy, ww, wh) => {
                    const visibleBottom = Math.min(keyboardTop, wy + wh);
                    TextInput.State.currentlyFocusedInput()?.measureInWindow((x, y, width, height) => {
                        const hidden = y + height + 16 - visibleBottom;
                        if (hidden > 0) scroll.current?.scrollTo({ y: offset.current + hidden, animated: true });
                    });
                });
            }, 250);
        });
        const hide = Keyboard.addListener("keyboardDidHide", () => setOverlap(0));
        return () => {
            clearTimeout(timer);
            show.remove();
            hide.remove();
        };
    }, [fit]);

    return (
        <View ref={wrapper} collapsable={false} style={[fit ? { flexShrink: 1 } : { flex: 1 }, { paddingBottom: overlap }]}>
            <ScrollView
                ref={scroll}
                keyboardShouldPersistTaps="handled"
                scrollEventThrottle={16}
                onScroll={(event) => {
                    offset.current = event.nativeEvent.contentOffset.y;
                    onScroll?.(event);
                }}
                {...props}>
                {children}
            </ScrollView>
        </View>
    );
};

export default KeyboardScrollView;
