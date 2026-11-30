import type { PropertyFee, StudentPropertyRoomType } from "@/types/property";

export interface AnnualAccommodationCost {
  requiredFees: PropertyFee[];
  optionalFees: PropertyFee[];
  total: number;
}

export function getAnnualAccommodationCost(
  room: StudentPropertyRoomType,
): AnnualAccommodationCost {
  const additionalFees = room.fees.slice(1);
  const requiredFees = additionalFees.filter((fee) => fee.required);
  const optionalFees = additionalFees.filter((fee) => !fee.required);

  return {
    requiredFees,
    optionalFees,
    total:
      room.annualRent +
      requiredFees.reduce((total, fee) => total + fee.amount, 0),
  };
}
