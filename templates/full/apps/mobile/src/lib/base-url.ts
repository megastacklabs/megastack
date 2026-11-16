import Constants from "expo-constants"

const API_PORT = 3001

/**
 * Where the API is. On a phone, `localhost` is the phone itself, not your computer. In development Metro already
 * serves the app from your computer (`hostUri` looks like `192.168.1.39:8081`), so its host is reused with the
 * API's port: that works on a real phone and on the Android emulator.
 * A real build sets EXPO_PUBLIC_API_URL (it is written into the app: never put a secret in an EXPO_PUBLIC_ variable).
 */
export const API_URL =
  process.env.EXPO_PUBLIC_API_URL ?? `http://${Constants.expoConfig?.hostUri?.split(":")[0] ?? "localhost"}:${API_PORT}`
