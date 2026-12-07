export interface FoodCategory {
  id: string;
  name: string;
  status: "allowed" | "prohibited";
  note?: string;
  items: string[];
}

export const FOOD_CATEGORIES: FoodCategory[] = [
  { id: "meat", name: "Meat & Poultry", status: "allowed", items: ["Steak", "Lean ground beef", "Chicken breast", "Chicken thighs", "Turkey", "Ground turkey", "Bison", "Lamb"] },
  { id: "seafood", name: "Fish & Seafood", status: "allowed", items: ["Salmon", "Tuna", "Cod", "Tilapia", "Shrimp", "Scallops", "Sardines", "Mahi-mahi"] },
  { id: "eggs-protein", name: "Eggs & Protein", status: "allowed", items: ["Whole eggs", "Egg whites", "Protein powder", "Protein shakes"] },
  { id: "dairy", name: "Dairy", status: "allowed", items: ["Greek yogurt", "Cottage cheese", "Milk", "Cheese", "Kefir", "Butter (in moderation)"] },
  { id: "fruit", name: "Fruit", status: "allowed", note: "All fruits", items: ["Bananas", "Berries", "Apples", "Oranges", "Mango", "Pineapple", "Watermelon", "Dates", "Grapes", "Kiwi"] },
  { id: "veg", name: "Vegetables", status: "allowed", note: "All vegetables", items: ["Broccoli", "Spinach", "Peppers", "Carrots", "Asparagus", "Zucchini", "Brussels sprouts", "Onions", "Cucumber", "Kale"] },
  { id: "carbs", name: "Carbs", status: "allowed", items: ["White rice", "Potatoes", "Sweet potatoes", "Sourdough bread"] },
  { id: "fats", name: "Healthy Fats", status: "allowed", items: ["Avocados", "Extra virgin olive oil", "Nuts", "Natural peanut butter"] },
  { id: "sweet", name: "Natural Sweeteners", status: "allowed", items: ["Honey", "Pure maple syrup", "Dates"] },
  { id: "drinks", name: "Drinks", status: "allowed", items: ["Water", "Black coffee", "Unsweetened tea", "Coconut water", "Electrolytes"] },
  { id: "fast", name: "Fast Food", status: "prohibited", items: ["Burgers & fries", "Drive-thru anything", "Pizza chains", "Fast-food chicken"] },
  { id: "sweets", name: "Sweets & Desserts", status: "prohibited", items: ["Candy", "Cookies", "Cakes", "Ice cream", "Pastries", "Donuts"] },
  { id: "snacks", name: "Processed Snacks", status: "prohibited", items: ["Chips", "Crackers", "Snack cakes", "Highly processed bars"] },
  { id: "fried", name: "Deep-Fried Foods", status: "prohibited", items: ["French fries", "Fried chicken", "Mozzarella sticks", "Onion rings"] },
  { id: "sugary-drinks", name: "Soda & Sugary Drinks", status: "prohibited", items: ["Soda", "Energy drinks with sugar", "Sweet tea", "Juice cocktails", "Sweetened coffee drinks"] },
  { id: "processed-meat", name: "Highly Processed Meats", status: "prohibited", items: ["Hot dogs", "Bologna", "Processed deli meats", "Jerky with added sugar"] },
  { id: "cheat", name: "Cheat Meals", status: "prohibited", items: ["Cheat meals", "Cheat days", "\"Just one bite\""] },
  { id: "alcohol", name: "Alcohol", status: "prohibited", note: "Only with a rush pass on a designated rush date (21+). Drinking is always optional.", items: ["Beer", "Wine", "Liquor", "Seltzers"] },
];
