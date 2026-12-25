export const NAMESPACES = [
  "Common",
  "Nav",
  "Login",
  "Onboarding",
  "Dashboard",
  "Barbers",
  "BarberDetail",
  "Clients",
  "ClientDetail",
  "Services",
  "Schedule",
  "Finance",
  "Analytics",
  "Profile",
  "KakaoMap",
  "YandexMap",
  "HijabFriendly",
] as const;

export type Namespace = (typeof NAMESPACES)[number];
