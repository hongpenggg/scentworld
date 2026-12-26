// Note families and the fragrance catalogue. Pure module: safe to import from Node.

/** Family name -> note names, in library order. A note may sit in two families; the first one wins. */
export const families = {
  "Floral": ["Rose", "Jasmine", "Lavender", "Ylang Ylang", "Tuberose", "Iris", "Violet", "Lily-of-the-valley", "Gardenia", "Freesia", "Magnolia", "Osmanthus", "Peony", "Lilac", "Carnation", "Heliotrope", "Orange Blossom", "Neroli", "Chamomile", "Geranium", "Honeysuckle", "Mimosa", "Narcissus", "Hyacinth", "Lotus", "Water Lily", "Frangipani", "Plumeria", "Wisteria", "Begonia", "Wild Cyclamen", "Clary Sage", "Marigold", "Saffron", "Immortelle", "Peach Blossom", "Cherry Blossom", "Apple Blossom", "Tiare Flower", "Orris Root", "White Rose", "Orchid", "Black Orchid", "Hawthorn", "Tobacco Flower"],
  "Woody": ["Sandalwood", "Cedar", "Vetiver", "Patchouli", "Oud", "Agarwood", "Cypress", "Pine", "Fir", "Spruce", "Juniper", "Rosewood", "Guaiacwood", "Oak", "Birch", "Cashmere Wood", "Hinoki", "Teak", "Ebony", "Mahogany", "Bamboo", "Driftwood", "Tree Moss", "Oakmoss", "Virginian Cedar", "Atlas Cedar", "Texas Cedar", "Papyrus", "Clearwood", "Iso E Super", "Tobacco", "Amberwood", "Woody Notes"],
  "Citrus": ["Bergamot", "Lemon", "Lime", "Orange", "Grapefruit", "Mandarin", "Tangerine", "Yuzu", "Pomelo", "Citron", "Blood Orange", "Bitter Orange", "Petitgrain", "Lemongrass", "Lemon Verbena", "Neroli", "Orange Blossom", "Kumquat", "Clementine", "Calamansi"],
  "Fruit": ["Apple", "Peach", "Pear", "Plum", "Apricot", "Fig", "Cherry", "Strawberry", "Raspberry", "Blackberry", "Blueberry", "Blackcurrant", "Redcurrant", "Gooseberry", "Grape", "Melon", "Watermelon", "Mango", "Papaya", "Passionfruit", "Lychee", "Guava", "Pomegranate", "Persimmon", "Quince", "Coconut", "Date", "Banana", "Pineapple", "Kiwi"],
  "Greens": ["Green Tea", "Black Tea", "White Tea", "Oolong Tea", "Mate", "Mint", "Spearmint", "Peppermint", "Basil", "Sage", "Rosemary", "Thyme", "Tarragon", "Bay Leaf", "Eucalyptus", "Galbanum", "Violet Leaf", "Fig Leaf", "Tomato Leaf", "Blackcurrant Leaf", "Geranium Leaf", "Ivy", "Fern", "Grass", "Cut Grass", "Clover", "Artemisia", "Angelica", "Celery", "Rhubarb", "Cucumber", "Green Apple", "Green Leaves"],
  "Musks": ["White Musk", "Musk", "Amber", "Ambergris", "Cashmeran", "Galaxolide", "Muscone", "Civetone", "Musk Ketone", "Celestolide", "Habanolide", "Helvetolide", "Tonkin Musk", "Deer Musk", "Beeswax", "Honey Wax", "Milk", "Skin Musk", "Ambrette", "Civet Musk"],
  "Warm Spices": ["Cinnamon", "Cassia", "Cardamom", "Clove", "Nutmeg", "Ginger", "Black Pepper", "Pink Pepper", "Sichuan Pepper", "Allspice", "Star Anise", "Coriander", "Cumin", "Saffron", "Turmeric", "Paprika", "Chili", "Fennel", "Caraway", "Juniper Berry", "Bay Leaf", "Tamarind", "Spice", "Spices"],
  "Synthetic": ["Ambroxan", "Iso E Super", "Hedione", "Calone", "Aldehyde", "Ozonic Notes", "Aquatic Notes", "Marine Notes", "Mineral Notes", "Metallic Notes", "Salty Notes", "Airy Notes", "Clean Notes", "Soapy Notes", "Powder Notes", "Amyl Salicylate", "Cetalox", "Ambrettolide"],
  "Gourmand": ["Vanilla", "Tonka Bean", "Chocolate", "Caramel", "Coffee", "Cocoa", "Honey", "Praline", "Almond", "Hazelnut", "Pistachio", "Chestnut", "Marzipan", "Nougat", "Toffee", "Butterscotch", "Maple Syrup", "Condensed Milk", "Whipped Cream", "Custard", "Crème Brûlée", "Cotton Candy", "Marshmallow", "Licorice", "Dark Chocolate"],
  "Aquatic": ["Sea Water", "Ocean Breeze", "Seaweed", "Algae", "Sea Salt", "Driftwood", "Sand", "Mineral Water", "Rain", "Ozone", "Waterfall", "River Water"],
  "Resinous": ["Frankincense", "Myrrh", "Benzoin", "Labdanum", "Elemi", "Copal", "Styrax", "Balsam Fir", "Peru Balsam", "Tolu Balsam", "Gum Arabic", "Pine Resin", "Amber Resin", "Incense", "Opopanax", "Fir Resin"],
  "Boozy": ["Rum", "Whiskey", "Cognac", "Brandy", "Wine", "Champagne", "Sake", "Beer", "Absinthe", "Gin"],
  "Earthy": ["Soil", "Wet Earth", "Peat", "Mushroom", "Truffle", "Moss", "Lichen", "Tree Bark", "Dry Wood", "Volcanic Rock", "Clay", "Black Truffle"],
  "Animalic": ["Leather", "Suede", "Castoreum", "Civet", "Hyraceum", "Ambergris", "Musk (animalic)", "Hide", "Fur", "Horse Saddle"]
};

/** Family name -> hex swatch, taken from the colour of the raw materials. Text on these needs care; use them as dots and bars. */
export const familyColors = {
  Floral: '#C4567A', Woody: '#7D5430', Citrus: '#D9A300', Fruit: '#D9663A', Greens: '#4C8A4A',
  Musks: '#8E7AA8', 'Warm Spices': '#B23A2B', Synthetic: '#3F7FB0', Gourmand: '#B7792F',
  Aquatic: '#2B8C99', Resinous: '#A8620F', Boozy: '#7A2F4F', Earthy: '#6E6A4C', Animalic: '#5B4A45'
};

/**
 * The fragrance catalogue. Pyramids are marketing descriptions, not formulas.
 * Item: {key, name, brand, top: string[], heart: string[], base: string[], description}
 */
export const CATALOG = [
  { key: 'issey', name: "L'Eau d'Issey Pour Homme", brand: 'Issey Miyake', top: ["Yuzu", "Lemon", "Bergamot", "Lemon Verbena", "Mandarin", "Cypress", "Calone", "Coriander", "Sage", "Tarragon"], heart: ["Lotus", "Nutmeg", "Lily-of-the-valley", "Geranium", "Saffron", "Cinnamon"], base: ["Vetiver", "Musk", "Cedar", "Sandalwood", "Amber", "Tobacco"], description: 'Fresh aquatic citrus and spice with a clean woody dry-down.' },
  { key: 'adg', name: 'Acqua di Giò', brand: 'Giorgio Armani', top: ['Lime', 'Lemon', 'Bergamot', 'Jasmine', 'Orange', 'Mandarin', 'Neroli'], heart: ['Sea Water', 'Jasmine', 'Calone', 'Rosemary', 'Peach', 'Freesia', 'Hyacinth', 'Violet', 'Coriander', 'Rose', 'Nutmeg'], base: ['White Musk', 'Cedar', 'Oakmoss', 'Patchouli', 'Amber'], description: 'Mediterranean marine freshness with aromatic herbs and woods.' },
  { key: 'eros', name: 'Eros EDT', brand: 'Versace', top: ['Mint', 'Apple', 'Lemon'], heart: ['Tonka Bean', 'Ambroxan', 'Geranium'], base: ['Vanilla', 'Virginian Cedar', 'Atlas Cedar', 'Vetiver', 'Oakmoss'], description: 'Fresh mint and apple over warm tonka, vanilla, and cedar.' },
  { key: 'yedp', name: 'Y Eau de Parfum', brand: 'Yves Saint Laurent', top: ['Apple', 'Ginger', 'Bergamot'], heart: ['Sage', 'Juniper Berry', 'Geranium'], base: ['Amber', 'Tonka Bean', 'Cedar', 'Vetiver', 'Frankincense'], description: 'Crisp aromatic woods with ambered depth.' },
  { key: 'santal33', name: 'Santal 33', brand: 'Le Labo', top: ['Sandalwood', 'Leather', 'Ambroxan'], heart: ['Papyrus', 'Virginian Cedar', 'Cardamom', 'Violet', 'Iris'], base: ['Amber'], description: 'Smoky sandalwood and leather with airy musks.' },
  { key: 'passage', name: "Passage d'Enfer", brand: "L'Artisan Parfumeur", top: ['Ginger', 'Rose'], heart: ['Frankincense', 'Lily-of-the-valley', 'Oud'], base: ['White Musk', 'Benzoin', 'Cedar', 'Sandalwood'], description: 'Incense-lily serenity with musky woods.' },
  { key: 'baie19', name: 'Baie 19', brand: 'Le Labo', top: ['Patchouli', 'Ozonic Notes', 'Green Leaves'], heart: ['Juniper Berry'], base: ['Ambroxan', 'Musk'], description: 'Petrichor-like greens, ozone, and modern musks.' },
  { key: 'another13', name: 'Another 13', brand: 'Le Labo', top: ['Pear', 'Apple', 'Bergamot'], heart: ['Ambrette', 'Amyl Salicylate', 'Moss', 'Jasmine'], base: ['Iso E Super', 'Cetalox', 'Helvetolide', 'Ambrettolide'], description: 'Skin-scent musks and abstract woody freshness.' },
  { key: 'englishpear', name: 'English Pear & Freesia', brand: 'Jo Malone', top: ['Pear', 'Melon'], heart: ['Freesia', 'Rose'], base: ['Musk', 'Patchouli', 'Rhubarb', 'Amber'], description: 'Juicy pear and freesia over soft musk and patchouli.' },
  { key: 'englishoak', name: 'English Oak & Hazelnut', brand: 'Jo Malone', top: ['Hazelnut'], heart: ['Cedar'], base: ['Oak'], description: 'Nutty woods with dry oak structure.' },
  { key: 'sauvage', name: 'Sauvage', brand: 'Dior', top: ['Bergamot', 'Black Pepper'], heart: ['Sichuan Pepper', 'Lavender', 'Pink Pepper', 'Vetiver', 'Patchouli', 'Geranium', 'Elemi'], base: ['Ambroxan', 'Cedar', 'Labdanum'], description: 'Bright peppery freshness over ambroxan and woods.' },
  { key: 'bleu', name: 'Bleu de Chanel', brand: 'Chanel', top: ['Grapefruit', 'Lemon', 'Mint', 'Pink Pepper'], heart: ['Ginger', 'Nutmeg', 'Jasmine', 'Iso E Super'], base: ['Incense', 'Cedar', 'Vetiver', 'Sandalwood', 'Patchouli', 'Labdanum', 'White Musk'], description: 'Fresh aromatic citrus with incense and woods.' },
  { key: 'chanel5', name: 'N°5', brand: 'Chanel', top: ['Aldehyde', 'Ylang Ylang', 'Neroli', 'Bergamot', 'Lemon'], heart: ['Iris', 'Jasmine', 'Rose', 'Orris Root', 'Lily-of-the-valley'], base: ['Civet Musk', 'Musk', 'Sandalwood', 'Amber', 'Moss', 'Vanilla', 'Vetiver', 'Patchouli'], description: 'The archetypal aldehydic floral with plush musky base.' },
  { key: 'shalimar', name: 'Shalimar', brand: 'Guerlain', top: ['Bergamot', 'Lemon'], heart: ['Iris', 'Jasmine', 'Rose'], base: ['Vanilla', 'Opopanax', 'Civet', 'Incense'], description: 'Oriental pillar with rich vanilla-resin depth.' },
  { key: 'missdior', name: 'Miss Dior (Original/Chérie)', brand: 'Dior', top: ['Galbanum', 'Green Leaves', 'Neroli'], heart: ['Rose', 'Jasmine', 'Lily-of-the-valley'], base: ['Oakmoss', 'Patchouli', 'Labdanum'], description: 'Green floral chypre structure with mossy elegance.' },
  { key: 'opium', name: 'Opium', brand: 'Yves Saint Laurent', top: ['Mandarin', 'Plum', 'Clove', 'Black Pepper'], heart: ['Jasmine', 'Rose', 'Carnation', 'Coriander'], base: ['Vetiver', 'Cedar', 'Sandalwood', 'Benzoin', 'Vanilla'], description: 'Spiced oriental with balsamic base.' },
  { key: 'ckone', name: 'CK One', brand: 'Calvin Klein', top: ['Bergamot', 'Cardamom', 'Pineapple', 'Green Tea'], heart: ['Jasmine', 'Violet', 'Rose', 'Iris'], base: ['Musk', 'Amber', 'Sandalwood', 'Oakmoss'], description: 'Clean citrus-tea freshness with transparent musk woods.' },
  { key: 'angel', name: 'Angel', brand: 'Thierry Mugler', top: ['Bergamot', 'Melon', 'Mandarin'], heart: ['Honey', 'Chocolate', 'Caramel'], base: ['Patchouli', 'Vanilla', 'Musk'], description: 'Era-defining gourmand patchouli signature.' },
  { key: 'lightblue', name: 'Light Blue', brand: 'Dolce & Gabbana', top: ['Lemon', 'Apple', 'Cedar'], heart: ['Bamboo', 'Jasmine', 'White Rose'], base: ['Cedar', 'Musk', 'Amber'], description: 'Crisp Mediterranean citrus-fruity floral.' },
  { key: 'flowerbomb', name: 'Flowerbomb', brand: 'Viktor & Rolf', top: ['Bergamot', 'Green Tea'], heart: ['Jasmine', 'Rose', 'Freesia', 'Orchid'], base: ['Patchouli', 'Musk', 'Amber'], description: 'Explosive floral bouquet with warm patchouli-musk dry-down.' },
  { key: 'aventus', name: 'Aventus', brand: 'Creed', top: ['Pineapple', 'Bergamot', 'Blackcurrant', 'Apple'], heart: ['Birch', 'Patchouli', 'Jasmine', 'Rose'], base: ['Oakmoss', 'Ambergris', 'Musk', 'Vanilla'], description: 'Fruity-smoky woods that redefined modern masculine trends.' },
  { key: 'blackorchid', name: 'Black Orchid', brand: 'Tom Ford', top: ['Black Truffle', 'Ylang Ylang', 'Bergamot'], heart: ['Black Orchid', 'Spice', 'Jasmine'], base: ['Patchouli', 'Vanilla', 'Sandalwood', 'Dark Chocolate', 'Incense'], description: 'Dark opulent floral-oriental.' },
  { key: 'oudwood', name: 'Oud Wood', brand: 'Tom Ford', top: ['Rosewood', 'Cardamom'], heart: ['Oud', 'Sandalwood', 'Vetiver'], base: ['Amber', 'Tonka Bean', 'Vanilla'], description: 'Smooth oud with creamy woods and amber warmth.' },
  { key: 'portraitlady', name: 'Portrait of a Lady', brand: 'Frederic Malle', top: ['Blackcurrant', 'Bergamot'], heart: ['Rose', 'Raspberry', 'Patchouli'], base: ['Sandalwood', 'Musk', 'Incense', 'Frankincense'], description: 'Grand rose-patchouli with deep incense trail.' },
  { key: 'tobaccovanille', name: 'Tobacco Vanille', brand: 'Tom Ford', top: ['Tobacco', 'Spices'], heart: ['Tobacco Flower', 'Jasmine', 'Vanilla'], base: ['Tonka Bean', 'Amber', 'Vetiver', 'Cocoa'], description: 'Rich tobacco vanilla with plush spice.' },
  { key: 'br540', name: 'Baccarat Rouge 540', brand: 'Maison Francis Kurkdjian', top: ['Jasmine', 'Saffron'], heart: ['Amberwood', 'Ambergris'], base: ['Fir Resin', 'Cedar'], description: 'Radiant amber-woody signature.' },
  { key: 'ambrenuit', name: 'Ambre Nuit', brand: 'Dior (Dior Privée)', top: ['Bergamot', 'Pink Pepper'], heart: ['Rose', 'Amber'], base: ['Cashmeran', 'Labdanum'], description: 'Soft spicy rose amber with resinous finish.' },
  { key: 'fahrenheit', name: 'Fahrenheit', brand: 'Dior', top: ['Violet Leaf', 'Lavender', 'Nutmeg', 'Hawthorn'], heart: ['Honeysuckle', 'Carnation', 'Cedar', 'Leather'], base: ['Sandalwood', 'Vetiver', 'Amber', 'Musk'], description: 'Iconic violet-leather contrast.' },
  { key: 'pologreen', name: 'Polo Green', brand: 'Ralph Lauren', top: ['Pine', 'Basil', 'Artemisia', 'Juniper'], heart: ['Leather', 'Tobacco', 'Jasmine'], base: ['Oakmoss', 'Patchouli', 'Vetiver', 'Cedar'], description: 'Classic aromatic chypre with rugged character.' },
  { key: 'amenpuremalt', name: 'A*Men (Pure Malt)', brand: 'Thierry Mugler', top: ['Patchouli', 'Lavender'], heart: ['Caramel', 'Coffee', 'Tobacco'], base: ['Woody Notes', 'Musk', 'Amber'], description: 'Boozy gourmand woody profile.' },
  { key: 'pourunhomme', name: 'Pour Un Homme de Caron', brand: 'Caron', top: ['Bergamot', 'Lavender'], heart: ['Lavender'], base: ['Vanilla', 'Musk', 'Amber'], description: 'Heritage lavender-vanilla benchmark.' },
  { key: 'neroliportofino', name: 'Neroli Portofino', brand: 'Tom Ford', top: ['Neroli', 'Lemon Verbena', 'Mandarin'], heart: ['Neroli', 'Jasmine', 'Orange Blossom'], base: ['Amber', 'Musk', 'Oakmoss'], description: 'Sparkling neroli citrus cologne style.' },
  { key: 'moondust', name: 'Moon Dust', brand: 'Byredo', top: ['Violet', 'Magnolia'], heart: ['Vetiver', 'Leather'], base: ['Ambroxan', 'White Musk'], description: 'Powdery-floral metallic woods with musky modernity.' },
  { key: 'fleurdumal', name: 'Fleur du Mal', brand: 'Serge Lutens', top: ['Cardamom', 'Lemon'], heart: ['Tuberose', 'Rose', 'Jasmine', 'Ylang Ylang'], base: ['Oud', 'Musk', 'Vanilla', 'Myrrh'], description: 'Spiced white floral with dark oriental base.' }
];

const familyOfName = new Map();
for (const [family, notes] of Object.entries(families)) {
  for (const note of notes) if (!familyOfName.has(note)) familyOfName.set(note, family);
}

/** Family of an exact note name; unknown names fall back to "Synthetic", as the app always has. */
export function getNoteFamily(name) {
  return familyOfName.get(name) || 'Synthetic';
}

/** Kebab id of a note name: "Crème Brûlée" -> "creme-brulee", "Musk (animalic)" -> "musk-animalic". */
export function noteId(name) {
  return String(name).normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}
