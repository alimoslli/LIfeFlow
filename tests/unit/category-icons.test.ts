import { describe, expect, it } from "vitest";
import { categoryIcon } from "@/lib/category-icons";
import { COLOR, MONO } from "@/components/pixel/art";

const DEFAULTS = [
  "Food & Dining",
  "Groceries",
  "Restaurants",
  "Coffee",
  "Food Delivery",
  "Bars & Alcohol",
  "Housing",
  "Rent",
  "Utilities",
  "Internet",
  "Transportation",
  "Gas",
  "EV Charging",
  "Rideshare",
  "Public Transit",
  "Parking",
  "Car Maintenance",
  "Shopping",
  "Clothing",
  "Electronics",
  "Household",
  "Online Shopping",
  "Entertainment",
  "Streaming",
  "Events",
  "Games",
  "Hobbies & Sports",
  "Health",
  "Pharmacy",
  "Fitness",
  "Medical",
  "Dental & Vision",
  "Mental Health",
  "Education",
  "Tuition",
  "Books & Supplies",
  "Bills & Subscriptions",
  "Phone",
  "Insurance",
  "Software",
  "Subscriptions",
  "Personal Care",
  "Cash & ATM",
  "Travel",
  "Flights",
  "Hotels & Lodging",
  "Activities",
  "Sports",
  "Gifts & Donations",
  "Fees & Interest",
  "Income",
  "Paycheck",
  "Side Income",
  "Interest Income",
  "Transfers",
  "Credit Card Payment",
  "Savings Transfer",
  "Investment Transfer",
];

describe("category to pixel icon", () => {
  it("matches what the picture shows", () => {
    expect(categoryIcon("Gas")).toBe("car");
    expect(categoryIcon("Restaurants")).toBe("meal");
    expect(categoryIcon("Coffee")).toBe("coffee");
    expect(categoryIcon("Groceries")).toBe("bag");
    expect(categoryIcon("Utilities")).toBe("idea");
  });
  it("is forgiving about case and spacing", () => {
    expect(categoryIcon("  food   DELIVERY ")).toBe("meal");
  });
  it("every default category lands on an icon we already draw", () => {
    for (const n of DEFAULTS) {
      const icon = categoryIcon(n);
      expect(icon in COLOR || icon in MONO, n).toBe(true);
    }
  });
  it("falls back to a neutral receipt, a transfer or pay by kind, never a guess", () => {
    expect(categoryIcon("Zebra grooming")).toBe("bill");
    expect(categoryIcon(null)).toBe("bill");
    expect(categoryIcon(null, "transfer")).toBe("sync");
    expect(categoryIcon(undefined, "income")).toBe("payday");
  });
});
