import type { MediaKey } from "./media";

export type Experience = {
  id: string;
  title: string;
  kicker: string;
  description: string;
  href: string;
  cta: { label: string; href: string };
  mediaKey: MediaKey;
};

export const experiences: Experience[] = [
  {
    id: "cottage", title: "Floating Cottage", kicker: "Float",
    description: "Your own deck on the open water, from 8 in the morning until 4 in the afternoon. Bring the whole barkada or the whole family.",
    href: "/floating-cottage", cta: { label: "Book the cottage", href: "/booking" }, mediaKey: "exp.cottage",
  },
  {
    id: "jetski", title: "Jetski Adventure", kicker: "Ride",
    description: "Wind in your face and spray at your back. The quickest way to feel the size of the sea around Samal.",
    href: "/activities#jetski", cta: { label: "Add a jetski ride", href: "/booking?add=jetski" }, mediaKey: "exp.jetski",
  },
  {
    id: "paddle", title: "Paddle Boarding", kicker: "Glide",
    description: "Calm water, a board and a paddle. Easy for first-timers, and quietly addictive for everyone else.",
    href: "/activities#paddle-hour", cta: { label: "Add a paddle board", href: "/booking?add=paddle-hour" }, mediaKey: "exp.paddle",
  },
  {
    id: "snorkel", title: "Snorkeling & Marine Exploration", kicker: "Explore",
    description: "Slip on a mask and look down. A whole other world goes about its day just below the surface.",
    href: "/activities#snorkel", cta: { label: "Add snorkel gear", href: "/booking?add=snorkel" }, mediaKey: "exp.snorkel",
  },
  {
    id: "relax", title: "Island Relaxation", kicker: "Unwind",
    description: "No schedule, no traffic. Just the sound of water under the floor and people you like around you.",
    href: "/floating-cottage", cta: { label: "Check available dates", href: "/booking" }, mediaKey: "exp.relax",
  },
];
