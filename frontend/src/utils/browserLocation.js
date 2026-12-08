export function getBrowserLocation() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('Location is unavailable in this browser.'))
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ latitude: coords.latitude, longitude: coords.longitude }),
      (error) => reject(new Error(error.code === 1 ? 'Allow location access in your browser to continue.' : 'Could not get your current location. Try again on campus.')),
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 },
    )
  })
}
