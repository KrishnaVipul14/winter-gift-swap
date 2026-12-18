import { GeoPlacesClient, SearchTextCommand } from '@aws-sdk/client-geo-places';
import type { Spot } from './contracts';
import { spotSchema } from './validation';

const places = new GeoPlacesClient({ region: 'ap-south-1' });

export async function searchPlaces(query: string, campus: Spot): Promise<Spot[]> {
  const { ResultItems } = await places.send(new SearchTextCommand({
    QueryText: query,
    BiasPosition: [campus.spotLng, campus.spotLat],
    IntendedUse: 'Storage',
    MaxResults: 8,
  }), { abortSignal: AbortSignal.timeout(5000) });
  return (ResultItems ?? []).flatMap(item => {
    const parsed = spotSchema.safeParse({
      spotName: item.Title,
      spotAddress: item.Address?.Label ?? item.Title,
      spotLng: item.Position?.[0],
      spotLat: item.Position?.[1],
    });
    return parsed.success ? [parsed.data] : [];
  });
}
