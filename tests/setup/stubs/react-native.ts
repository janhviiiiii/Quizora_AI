// Minimal stand-in for react-native in Node unit tests.
export const Platform = { OS: "test", select: <T>(o: { default?: T }) => o.default };
export const Share = { share: async () => ({ action: "dismissedAction" }) };
