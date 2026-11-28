import { fetchGeocodeApiData } from "@/lib/apiServices";
import { boundsOfBbox } from "@/lib/interface36";
import useMapStore from "@/stores/useMapStore";

/**
 * "Show me Paris" (CAP-c17): the chat only names the place; the map moves there like after a pick
 * in the address box (the same geocoder, the first hit's box). True when the map moved.
 */
export const panToPlace = async (place: string): Promise<boolean> => {
  const features = await fetchGeocodeApiData(place);
  const bounds = boundsOfBbox(features?.[0]?.bbox);
  if (!bounds) return false;
  useMapStore.getState().setBounds(bounds);
  return true;
};
