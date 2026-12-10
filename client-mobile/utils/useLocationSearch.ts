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

export const useLocationSearch = () => {
    const [pickupAddress, setPickupAddress] = useState("");
    const [pickupLocation, setPickupLocation] = useState<PickupLocation | null>(null);
    const [locationError, setLocationError] = useState("");
    const [isSearchingLocation, setIsSearchingLocation] = useState(false);
    const [addressSuggestions, setAddressSuggestions] = useState<AddressSuggestion[]>([]);
    const lastSearchAt = useRef(0);

    const handlePickupAddressChange = (value: string) => {
        setPickupAddress(value);
        setPickupLocation(null);
        setLocationError("");
        setAddressSuggestions([]);
    };

    // Gợi ý giống ô tìm kiếm Google Maps: chờ người dùng nhập xong một đoạn
    // rồi truy vấn OpenStreetMap/Nominatim, lấy tối đa 5 địa chỉ trong TP.HCM.
    useEffect(() => {
        const query = pickupAddress.trim();
        if (query.length < 3) {
            return;
        }

        const timer = setTimeout(() => {
            void (async () => {
                try {
                    const url =
                        `https://nominatim.openstreetmap.org/search?format=jsonv2` +
                        `&limit=5&countrycodes=vn&bounded=1` +
                        `&viewbox=${NOMINATIM_HO_CHI_MINH_VIEWBOX}` +
                        `&accept-language=vi&q=${encodeURIComponent(query)}`;
                    const response = await fetch(url, {
                        headers: {
                            Accept: "application/json",
                            "Accept-Language": "vi",
                            "User-Agent": "VehicleServiceMobile/1.0",
                        },
                    });
                    if (!response.ok) return;

                    const results: NominatimResult[] = await response.json();
                    const suggestions = results
                        .map((result) => ({
                            placeId: result.place_id,
                            displayName: result.display_name,
                            latitude: Number(result.lat),
                            longitude: Number(result.lon),
                        }))
                        .filter((item) =>
                            Number.isFinite(item.latitude)
                            && Number.isFinite(item.longitude)
                            && isWithinHoChiMinhBounds(item.latitude, item.longitude)
                        );
                    setAddressSuggestions(suggestions);
                } catch {
                    setAddressSuggestions([]);
                }
            })();
        }, 400);

        return () => clearTimeout(timer);
    }, [pickupAddress]);

    // Khi chọn bằng GPS: đổi tọa độ thành địa chỉ gần nhất để hiển thị trong ô nhập.
    const setPickupLocationFromCoordinates = async (latitude: number, longitude: number) => {
        if (!isWithinHoChiMinhBounds(latitude, longitude)) {
            setPickupLocation(null);
            setLocationError("Chỉ hỗ trợ vị trí trong khu vực TP.HCM.");
            throw new Error("Vị trí hiện tại nằm ngoài khu vực TP.HCM.");
        }

        let address: string;
        try {
            const [place] = await Location.reverseGeocodeAsync({ latitude, longitude });
            const street = [place?.streetNumber, place?.street].filter(Boolean).join(" ");
            const addressParts = [
                place?.name,
                street,
                place?.district,
                place?.subregion,
                place?.city,
                place?.region,
            ].filter((part): part is string => Boolean(part?.trim()));
            address = [...new Set(addressParts)].join(", ");
            if (!address) throw new Error("No nearby address returned");
        } catch {
            setPickupLocation(null);
            setLocationError("Không lấy được địa chỉ gần vị trí GPS. Vui lòng thử lại.");
            throw new Error("Không lấy được địa chỉ gần vị trí GPS. Vui lòng thử lại.");
        }

        setPickupAddress(address);
        setPickupLocation({ latitude, longitude, address });
        setLocationError("");
    };

    const searchPickupLocation = async () => {
        const query = pickupAddress.trim();
        if (!query) {
            setLocationError("Nhập địa chỉ hoặc tên địa điểm trước khi tìm.");
            return;
        }
        if (Date.now() - lastSearchAt.current < 1000) {
            setLocationError("Vui lòng chờ một giây rồi thử tìm lại.");
            return;
        }

        lastSearchAt.current = Date.now();
        setIsSearchingLocation(true);
        setLocationError("");

        try {
            const url =
                `https://nominatim.openstreetmap.org/search?format=jsonv2` +
                `&limit=5&countrycodes=vn&bounded=1` +
                `&viewbox=${NOMINATIM_HO_CHI_MINH_VIEWBOX}` +
                `&accept-language=vi&q=${encodeURIComponent(query)}`;
            const response = await fetch(url, {
                headers: {
                    Accept: "application/json",
                    "Accept-Language": "vi",
                    "User-Agent": "VehicleServiceMobile/1.0",
                },
            });

            if (!response.ok) {
                throw new Error(`Geocoding request failed: ${response.status}`);
            }

            const results: NominatimResult[] = await response.json();
            const suggestions = results
                .map((result) => ({
                    placeId: result.place_id,
                    displayName: result.display_name,
                    latitude: Number(result.lat),
                    longitude: Number(result.lon),
                }))
                .filter((item) =>
                    Number.isFinite(item.latitude)
                    && Number.isFinite(item.longitude)
                    && isWithinHoChiMinhBounds(item.latitude, item.longitude)
                );

            setAddressSuggestions(suggestions);
            const result = suggestions[0];
            if (!result) {
                setPickupLocation(null);
                setLocationError("Không tìm thấy địa chỉ. Hãy thử nhập tên đường hoặc quận.");
                return;
            }

            // Giữ nguyên nội dung người dùng đã nhập trên ô địa chỉ.
            // Chỉ dùng kết quả tìm kiếm để đặt ghim và tọa độ trên bản đồ.
            setPickupAddress(query);
            setPickupLocation({ latitude: result.latitude, longitude: result.longitude, address: query });
        } catch {
            setPickupLocation(null);
            setLocationError("Không thể tìm địa chỉ lúc này. Kiểm tra mạng rồi thử lại.");
        } finally {
            setIsSearchingLocation(false);
        }
    };

    // Khi người dùng chọn một gợi ý, dùng địa chỉ đầy đủ và tọa độ của mục đó.
    const selectAddressSuggestion = (suggestion: AddressSuggestion) => {
        setPickupAddress(suggestion.displayName);
        setPickupLocation({
            latitude: suggestion.latitude,
            longitude: suggestion.longitude,
            address: suggestion.displayName,
        });
        setAddressSuggestions([]);
        setLocationError("");
    };

    return {
        pickupAddress,
        pickupLocation,
        locationError,
        isSearchingLocation,
        addressSuggestions,
        handlePickupAddressChange,
        setPickupLocationFromCoordinates,
        searchPickupLocation,
        selectAddressSuggestion,
    };
};
