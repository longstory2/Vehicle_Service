import type { ComponentType } from "react";

type MapLocation = {
    latitude: number;
    longitude: number;
    address: string;
};

declare const LeafletMap: ComponentType<{
    location: MapLocation | null;
    technicianLocation?: Pick<MapLocation, "latitude" | "longitude"> | null;
    pickupLabel?: string;
    onPickLocation?: (location: { latitude: number; longitude: number }) => void;
}>;

export default LeafletMap;
