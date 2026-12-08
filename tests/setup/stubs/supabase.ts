// Unit tests never talk to Supabase; any accidental call fails loudly.
export const supabase = new Proxy(
  {},
  {
    get() {
      throw new Error("Supabase is not available in unit tests.");
    },
  },
);
