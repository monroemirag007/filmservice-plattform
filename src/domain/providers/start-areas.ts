/**
 * Startbereiche für die ersten Partner (Vorgabe der Inhaberin, 21.11.2026).
 * Jeder Bereich ist eine Servicekategorie; Unterkategorien zählen mit
 * (z. B. "Musikrechte" zählt für Medienrecht).
 */
export const START_AREAS = [
  { key: "media_law", label: "Medienrecht" },
  { key: "film_insurance", label: "Filmversicherung" },
  { key: "tax_advice", label: "Steuerberatung" },
  { key: "funding", label: "Förderberatung" },
  { key: "equipment", label: "Equipment" },
  { key: "locations", label: "Locations" },
  { key: "post_production", label: "Postproduktion" },
  { key: "production_services", label: "Produktionsdienstleister" },
  { key: "distribution", label: "Distribution" },
  { key: "film_commission", label: "Film Commission" },
] as const;
