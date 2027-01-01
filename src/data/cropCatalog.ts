import { CropStoreCategory } from '../types';

export const STORE_CATEGORIES: CropStoreCategory[] = [
  'All',
  'Cereals & Millets',
  'Pulses',
  'Oilseeds',
  'Cash Crops',
  'Spices & Plantation',
  'Fruits & Vegetables',
];

export const CATEGORY_IMAGES: Record<Exclude<CropStoreCategory, 'All'>, string> = {
  'Cereals & Millets': '/src/assets/images/crop_cat_cereals_1798654009229.jpg',
  Pulses: '/src/assets/images/crop_cat_pulses_1798654010787.jpg',
  Oilseeds: '/src/assets/images/crop_cat_oilseeds_1798654011345.jpg',
  'Cash Crops': '/src/assets/images/crop_cat_cash_1798654010128.jpg',
  'Spices & Plantation': '/src/assets/images/crop_cat_spices_1798654011592.jpg',
  'Fruits & Vegetables': '/src/assets/images/crop_cat_produce_1798654011983.jpg',
};

export const STORE_HERO_IMAGE = '/src/assets/images/hero_wheat_harvest_1796305768724.jpg';
export const SUGARCANE_IMAGE = '/src/assets/images/crop_sugarcane_1798739591124.jpg';

export function getCropImage(
  commodity: string,
  category: Exclude<CropStoreCategory, 'All'>
): string {
  if (commodity.toLowerCase().includes('sugarcane')) {
    return SUGARCANE_IMAGE;
  }
  return CATEGORY_IMAGES[category];
}

export const CATEGORY_ICONS: Record<Exclude<CropStoreCategory, 'All'>, string> = {
  'Cereals & Millets': 'grain',
  Pulses: 'eco',
  Oilseeds: 'water_drop',
  'Cash Crops': 'agriculture',
  'Spices & Plantation': 'local_florist',
  'Fruits & Vegetables': 'nutrition',
};

export function classifyCropCategory(
  commodity: string
): Exclude<CropStoreCategory, 'All'> {
  const c = commodity.toLowerCase();
  if (
    c.includes('wheat') ||
    c.includes('paddy') ||
    c.includes('rice') ||
    c.includes('ragi') ||
    c.includes('jowar') ||
    c.includes('bajra') ||
    c.includes('maize') ||
    c.includes('barley') ||
    c.includes('millet') ||
    c.includes('sorghum')
  ) {
    return 'Cereals & Millets';
  }
  if (
    c.includes('tur') ||
    c.includes('arhar') ||
    c.includes('moong') ||
    c.includes('urad') ||
    c.includes('chana') ||
    c.includes('gram') ||
    c.includes('lentil') ||
    c.includes('masoor') ||
    c.includes('peas')
  ) {
    return 'Pulses';
  }
  if (
    c.includes('soybean') ||
    c.includes('mustard') ||
    c.includes('groundnut') ||
    c.includes('sunflower') ||
    c.includes('sesame') ||
    c.includes('castor') ||
    c.includes('rapeseed') ||
    c.includes('peanut')
  ) {
    return 'Oilseeds';
  }
  if (
    c.includes('cotton') ||
    c.includes('sugarcane') ||
    c.includes('coconut') ||
    c.includes('copra') ||
    c.includes('jute') ||
    c.includes('tobacco')
  ) {
    return 'Cash Crops';
  }
  if (
    c.includes('chilli') ||
    c.includes('turmeric') ||
    c.includes('arecanut') ||
    c.includes('pepper') ||
    c.includes('coffee') ||
    c.includes('cardamom') ||
    c.includes('coriander') ||
    c.includes('cumin') ||
    c.includes('ginger')
  ) {
    return 'Spices & Plantation';
  }
  return 'Fruits & Vegetables';
}
