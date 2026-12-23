import { useEffect, useRef, useState } from "react";
import * as Location from "expo-location";
import {
    isWithinHoChiMinhBounds,
    NOMINATIM_HO_CHI_MINH_VIEWBOX,
} from "../constants/serviceArea";

export type PickupLocation = {
    latitude: number;
    longitude: number;
    address: string;
};

type NominatimResult = {
    place_id: number;
    lat: string;
    lon: string;
    display_name: string;
};

export type AddressSuggestion = {
    placeId: number;
    displayName: string;
    latitude: number;
    longitude: number;
};

// Số nhà ở đầu chuỗi: "12", "12A", "135/17/4", "số 5"
const HOUSE_NUMBER = /^\s*(?:số\s*)?(\d+[\p{L}]?(?:[/-][\p{L}\p{N}]+)*)[\s,]+/iu;

const getFallbackSearchQuery = (query: string) =>
    HOUSE_NUMBER.test(query) ? query.replace(HOUSE_NUMBER, "").trim() : "";

// Bản đồ không có số nhà đã gõ thì ghép số nhà vào trước địa chỉ tìm được
const withHouseNumber = (query: string, found: string) => {
    const house = query.match(HOUSE_NUMBER)?.[1];
    const hasHouse = !house || found.split(/[\s,]+/).includes(house);
    return hasHouse ? found : `${house} ${found}`;
};

const NOMINATIM = "https://nominatim.openstreetmap.org";
const HEADERS = { "Accept-Language": "vi", "User-Agent": "VehicleServiceMobile/1.0" };

// Tìm theo chữ: thử nguyên câu, không có thì bỏ số nhà và tìm theo tên đường
const searchAddress = async (query: string): Promise<AddressSuggestion[]> => {
    for (const q of [query, getFallbackSearchQuery(query)].filter(Boolean)) {
        const response = await fetch(
            `${NOMINATIM}/search?format=jsonv2&limit=5&countrycodes=vn&bounded=1` +
            `&viewbox=${NOMINATIM_HO_CHI_MINH_VIEWBOX}&q=${encodeURIComponent(q)}`,
            { headers: HEADERS },
        );
        if (!response.ok) throw new Error("Search failed");
        const results: NominatimResult[] = await response.json();
        const found = results
            .map((r) => ({
                placeId: r.place_id,
                displayName: withHouseNumber(query, r.display_name),
                latitude: Number(r.lat),
                longitude: Number(r.lon),
            }))
            .filter((r) => isWithinHoChiMinhBounds(r.latitude, r.longitude));
        if (found.length) return found;
    }
    return [];
};

// Tọa độ → địa chỉ. Dùng Nominatim, lỗi thì dùng bộ tra địa chỉ của điện thoại
const reverseAddress = async (latitude: number, longitude: number): Promise<string> => {
    try {
        const response = await fetch(
            `${NOMINATIM}/reverse?format=jsonv2&zoom=18&lat=${latitude}&lon=${longitude}`,
            { headers: HEADERS },
        );
        const data = await response.json();
        if (data?.display_name) return data.display_name;
    } catch {
        // thử cách dưới
    }
    const [place] = await Location.reverseGeocodeAsync({ latitude, longitude });
    const street = [place?.streetNumber, place?.street].filter(Boolean).join(" ");
    const parts = [street || place?.name, place?.district, place?.subregion, place?.city, place?.region];
    const address = [...new Set(parts.filter(Boolean))].join(", ");
    if (!address) throw new Error("No address");
    return address;
};

export const useLocationSearch = () => {
    const [pickupAddress, setPickupAddress] = useState("");
    const [pickupLocation, setPickupLocation] = useState<PickupLocation | null>(null);
    const [locationError, setLocationError] = useState("");
    const [isSearchingLocation, setIsSearchingLocation] = useState(false);
    const [addressSuggestions, setAddressSuggestions] = useState<AddressSuggestion[]>([]);
    const lastSearchAt = useRef(0);
    const suppressAddressSuggestions = useRef(false);

    const requestId = useRef(0); // chỉ nhận kết quả của thao tác mới nhất

    const handlePickupAddressChange = (value: string) => {
        requestId.current += 1;
        suppressAddressSuggestions.current = false;
        setPickupAddress(value);
        setPickupLocation(null);
        setLocationError("");
        setAddressSuggestions([]);
    };

    // Gợi ý khi đang gõ (chờ 600ms sau phím cuối)
    useEffect(() => {
        const query = pickupAddress.trim();
        if (query.length < 3 || suppressAddressSuggestions.current) return;

        let isStale = false;
        const timer = setTimeout(() => {
            searchAddress(query)
                .catch(() => [])
                .then((found) => {
                    if (!isStale && !suppressAddressSuggestions.current) setAddressSuggestions(found);
                });
        }, 600);
        return () => {
            isStale = true;
            clearTimeout(timer);
        };
    }, [pickupAddress]);

    // Chốt một điểm: điền ô địa chỉ, đặt ghim, đóng gợi ý
    const applyLocation = (location: PickupLocation) => {
        suppressAddressSuggestions.current = true;
        setAddressSuggestions([]);
        setPickupAddress(location.address);
        setPickupLocation(location);
        setLocationError("");
    };

    // Nút GPS
    const setPickupLocationFromCoordinates = async (latitude: number, longitude: number) => {
        if (!isWithinHoChiMinhBounds(latitude, longitude)) {
            throw new Error("Vị trí hiện tại nằm ngoài khu vực TP.HCM.");
        }
        const id = ++requestId.current;
        const address = await reverseAddress(latitude, longitude).catch(() => {
            throw new Error("Không lấy được địa chỉ gần vị trí GPS. Vui lòng thử lại.");
        });
        if (id === requestId.current) applyLocation({ latitude, longitude, address });
    };

    // Chạm bản đồ hoặc kéo ghim
    const setPickupLocationFromMapCoordinates = async (latitude: number, longitude: number) => {
        if (!isWithinHoChiMinhBounds(latitude, longitude)) {
            setLocationError("Chỉ hỗ trợ vị trí trong khu vực TP.HCM.");
            return;
        }
        // Chỉ chỉnh ghim vài chục mét quanh địa chỉ có số nhà → giữ nguyên địa chỉ đó
        const old = pickupLocation;
        if (old && HOUSE_NUMBER.test(old.address)
            && Math.abs(old.latitude - latitude) < 0.001 && Math.abs(old.longitude - longitude) < 0.001) {
            requestId.current += 1;
            applyLocation({ latitude, longitude, address: old.address });
            return;
        }
        const id = ++requestId.current;
        try {
            const address = await reverseAddress(latitude, longitude);
            if (id === requestId.current) applyLocation({ latitude, longitude, address });
        } catch {
            if (id === requestId.current) setLocationError("Không lấy được địa chỉ tại điểm này.");
        }
    };

    // Nút Tìm / phím Enter
    const searchPickupLocation = async () => {
        const query = pickupAddress.trim();
        if (!query) {
            setLocationError("Nhập địa chỉ hoặc tên địa điểm trước khi tìm.");
            return;
        }
        if (Date.now() - lastSearchAt.current < 1000) return;
        lastSearchAt.current = Date.now();

        const id = ++requestId.current;
        suppressAddressSuggestions.current = true;
        setAddressSuggestions([]);
        setIsSearchingLocation(true);
        setLocationError("");
        try {
            const [result] = await searchAddress(query);
            if (id !== requestId.current) return;
            if (!result) {
                setLocationError("Không tìm thấy. Thử thêm tên đường, quận hoặc chạm vào bản đồ.");
                return;
            }
            applyLocation({ latitude: result.latitude, longitude: result.longitude, address: result.displayName });
        } catch {
            if (id === requestId.current) setLocationError("Không thể tìm địa chỉ lúc này. Kiểm tra mạng rồi thử lại.");
        } finally {
            setIsSearchingLocation(false);
        }
    };

    const selectAddressSuggestion = (suggestion: AddressSuggestion) => {
        requestId.current += 1;
        applyLocation({
            latitude: suggestion.latitude,
            longitude: suggestion.longitude,
            address: suggestion.displayName,
        });
    };

    return {
        pickupAddress,
        pickupLocation,
        locationError,
        isSearchingLocation,
        addressSuggestions,
        handlePickupAddressChange,
        setPickupLocationFromCoordinates,
        setPickupLocationFromMapCoordinates,
        searchPickupLocation,
        selectAddressSuggestion,
    };
};
