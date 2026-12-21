export type PropertyAvailability =
  | "available"
  | "limited"
  | "occupied"
  | "unavailable";

export interface PropertyFee {
  label: string;
  amount: number;
  required: boolean;
}

export interface StudentPropertyImage {
  id: string;
  url: string;
  altText: string;
  sortOrder: number;
}

export interface StudentPropertyRoomType {
  feeUnavailable?: boolean;
  id: string;
  name: string;
  annualRent: number;
  totalRooms: number;
  availableRooms: number;
  unavailableRooms: number;
  capacity: number | null;
  availability: PropertyAvailability;
  fees: PropertyFee[];
  availabilityUpdatedAt: string;
}

export interface StudentProperty {
  id: string;
  slug: string;
  name: string;
  universityId?: string | null;
  university: string;
  area: string;
  /**
   * The primary (lowest-priced) room type. Kept on the property so cards and
   * filters can show a single starting price without losing the full room list.
   */
  roomType: string;
  annualRent: number;
  totalRooms: number;
  availableRooms: number;
  unavailableRooms: number;
  availability: PropertyAvailability;
  roomTypes: StudentPropertyRoomType[];
  images: StudentPropertyImage[];
  facilities: string[];
  description: string;
  distanceFromCampus: string;
  utilities: string[];
  securityDetails?: string;
  connectivityDetails?: string;
  fees: PropertyFee[];
  availabilityUpdatedAt: string;
  verified?: boolean;
  inventoryUnavailable?: boolean;
}
