export type PositionProblem = 'unsupported' | 'refused' | 'notFound';

const PERMISSION_DENIED = 1;

const askBrowser = (options: PositionOptions) =>
  new Promise<GeolocationPosition>((resolve, reject) =>
    navigator.geolocation.getCurrentPosition(resolve, reject, options)
  );

/** The visitor's position. Rejects with a PositionProblem when there is none. */
export async function findPosition(): Promise<{ lat: number; lng: number }> {
  const problem = (reason: PositionProblem) => reason;
  if (!navigator.geolocation) throw problem('unsupported');

  // The quick way (Wi-Fi and phone network) first, then GPS, which is slower but works without them
  const attempts: PositionOptions[] = [
    { enableHighAccuracy: false, timeout: 8000, maximumAge: 5 * 60 * 1000 },
    { enableHighAccuracy: true, timeout: 15000, maximumAge: 5 * 60 * 1000 },
  ];
  for (const options of attempts) {
    try {
      const { coords } = await askBrowser(options);
      return { lat: coords.latitude, lng: coords.longitude };
    } catch (error) {
      if ((error as GeolocationPositionError).code === PERMISSION_DENIED) throw problem('refused');
    }
  }
  throw problem('notFound');
}

/**
 * A precise position from the GPS, for a visitor standing at a restaurant to correct its place
 * on the map. Rejects with 'notPrecise' when the phone cannot tell within 100 metres.
 */
export async function findPrecisePosition(): Promise<{ lat: number; lng: number; accuracy: number }> {
  if (!navigator.geolocation) throw 'unsupported';
  try {
    const { coords } = await askBrowser({ enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
    if (coords.accuracy > 100) throw 'notPrecise';
    return { lat: coords.latitude, lng: coords.longitude, accuracy: Math.round(coords.accuracy) };
  } catch (error) {
    if (error === 'notPrecise') throw error;
    throw (error as GeolocationPositionError).code === PERMISSION_DENIED ? 'refused' : 'notFound';
  }
}
