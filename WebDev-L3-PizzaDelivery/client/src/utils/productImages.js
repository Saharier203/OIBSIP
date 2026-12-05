import margherita from '../assets/products/margherita.jpg';
import farmhouse from '../assets/products/farmhouse.jpg';
import peppyPaneer from '../assets/products/peppy-paneer.jpg';
import veggieSupreme from '../assets/products/veggie-supreme.jpg';
import bbqChicken from '../assets/products/bbq-chicken.jpg';

const PIZZA_IMAGES = {
  'pizza-margherita': margherita,
  'pizza-farmhouse': farmhouse,
  'pizza-peppy-paneer': peppyPaneer,
  'pizza-veggie-supreme': veggieSupreme,
  'pizza-bbq-chicken': bbqChicken,
};

const normalize = (value) =>
  String(value ?? '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

export function getPizzaImage(pizza) {
  if (!pizza) return '';

  if (typeof pizza === 'string') {
    const key = normalize(pizza).replace(/^pizza-/, '');
    return PIZZA_IMAGES[`pizza-${key}`] || '';
  }

  if (pizza.image) return pizza.image;

  return (
    PIZZA_IMAGES[pizza.slug] ||
    PIZZA_IMAGES[`pizza-${normalize(pizza.name)}`] ||
    ''
  );
}

export default PIZZA_IMAGES;
