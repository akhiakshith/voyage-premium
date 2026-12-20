// Real India properties, each checked against the property's own official
// website on 20 Dec 2026. We deliberately store NO price, rating or review
// numbers: those change daily and would be invented. Cards send people to the
// official site and to live search links instead.
// Photos are regional photos of the area (Unsplash), not of the property.

export type VerifiedStay = {
  id: number;
  name: string;
  location: string;
  category: "Hotels" | "Villas" | "Resorts" | "Homestays" | "Apartments" | "Unique Stays";
  image: string;
  tag: string;
  website: string;
  note: string;
  verifiedOn: string;
};

const photo = (id: string) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=1000&q=85`;
const VERIFIED = "2026-12-20";

export const indiaStays: VerifiedStay[] = [
  {
    id: 101,
    name: "Suryagarh",
    location: "Jaisalmer, Rajasthan",
    category: "Hotels",
    image: photo("1578999935853-4ec5fa6c1f60"),
    tag: "Desert fort hotel",
    website: "https://www.suryagarh.com",
    note: "Hotel on Sam Road, the gateway to the Thar Desert.",
    verifiedOn: VERIFIED,
  },
  {
    id: 102,
    name: "Chamba Camp Thiksey",
    location: "Thiksey, Leh, Ladakh",
    category: "Unique Stays",
    image: photo("1648851460314-ba293ba2cdcf"),
    tag: "Luxury tents · 1 May–10 Oct",
    website: "https://tutc.com/chamba-camp-thiksey.php",
    note: "Luxury tented camp below Thiksey Monastery, run with the local community. Open only 1 May to 10 October.",
    verifiedOn: VERIFIED,
  },
  {
    id: 103,
    name: "Cherrapunjee Holiday Resort",
    location: "Sohra (Cherrapunji), Meghalaya",
    category: "Resorts",
    image: photo("1742494267580-e026d3737f65"),
    tag: "Family-run, root bridges",
    website: "https://cherrapunjee.com",
    note: "Family-run nature resort in the Khasi Hills, close to living root bridges and waterfalls.",
    verifiedOn: VERIFIED,
  },
  {
    id: 104,
    name: "Glenburn Tea Estate",
    location: "Darjeeling, West Bengal",
    category: "Unique Stays",
    image: photo("1590256518627-c9f8a6855185"),
    tag: "Tea estate bungalows",
    website: "https://glenburnteaestate.com",
    note: "Working tea plantation above the Rungeet river with bungalows, suites and a campsite, facing Kanchenjunga.",
    verifiedOn: VERIFIED,
  },
  {
    id: 105,
    name: "Evolve Back, Coorg",
    location: "Siddapur, Coorg, Karnataka",
    category: "Resorts",
    image: photo("1710612198146-77512950a4b7"),
    tag: "Pool villas in a coffee estate",
    website: "https://www.evolveback.com/evolve-back-coorg/",
    note: "Luxury resort on a working coffee and spice plantation, with private pool villas and cottages.",
    verifiedOn: VERIFIED,
  },
  {
    id: 106,
    name: "Brunton Boatyard",
    location: "Fort Kochi, Kerala",
    category: "Hotels",
    image: photo("1583768522824-792bf08ef0bc"),
    tag: "Heritage waterfront",
    website: "https://www.cghearth.com/brunton-boatyard",
    note: "Colonial-style heritage hotel by CGH Earth with 22 rooms, all facing the sea.",
    verifiedOn: VERIFIED,
  },
  {
    id: 107,
    name: "Palais de Mahe",
    location: "French Quarter, Pondicherry",
    category: "Hotels",
    image: photo("1677951221673-09be408d2ddf"),
    tag: "Colonial mansion",
    website: "https://www.cghearth.com/palais-de-mahe",
    note: "Boutique stay in a colonial mansion on rue de Bussy, about 50 m from the seaside promenade.",
    verifiedOn: VERIFIED,
  },
  {
    id: 108,
    name: "Taj Lake Palace",
    location: "Lake Pichola, Udaipur, Rajasthan",
    category: "Hotels",
    image: photo("1633702738734-443da2c18f3c"),
    tag: "Palace on the lake",
    website: "https://www.tajhotels.com/en-in/taj/taj-lake-palace-udaipur/",
    note: "Heritage palace hotel on Lake Pichola with 65 rooms and 18 suites.",
    verifiedOn: VERIFIED,
  },
];

/** Case-insensitive match used by the search box. */
export function matchesVerifiedSearch(stay: VerifiedStay, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [stay.name, stay.location, stay.category, stay.tag].join(" ").toLowerCase().includes(q);
}
