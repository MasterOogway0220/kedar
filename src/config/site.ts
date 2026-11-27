// Every fact shown on the site lives here, copied from the previous site (files/). Change it here only.
export const SITE = {
  name: "Kedar D. Oak",
  role: "SEBI-Registered Research Analyst",
  reg: "INH000001055",
  phone: "9820769466",
  email: "Kedaroak_13@rediffmail.com",
  updated: "March 2026",
} as const;

export const SOCIAL = [
  { label: "LinkedIn", href: "https://www.linkedin.com/in/kedar-oak" },
  { label: "Instagram", href: "https://www.instagram.com/kedar.oak19" },
  { label: "Facebook", href: "https://www.facebook.com/share/1ApUnLCszC/" },
] as const;

export const DOCS = [
  { label: "Investor Charter", href: "/docs/investor-charter.pdf" },
  { label: "Investor Complaints", href: "/docs/investor-complaints.pdf" },
  { label: "MITC", href: "/docs/mitc.pdf" },
  { label: "Terms and Conditions", href: "/docs/terms-and-conditions.pdf" },
] as const;

export const NAV = [
  { href: "/articles", label: "Articles" },
  { href: "/gallery", label: "Gallery" },
] as const;

export const STATS = [
  { value: "21+", label: "Years experience" },
  { value: "2K+", label: "Satisfied customers" },
] as const;

export const STRENGTHS = [
  "Rich Market Experience",
  "Risk Awareness & Market Psychology",
  "Data-Driven Approach",
  "Focus on Research and Discipline",
];

export const SERVICES = [
  {
    title: "Portfolio Review & Optimization",
    intro:
      "Many investors hold portfolios that are fragmented, underperforming, or misaligned with their goals. My expertise helps them:",
    points: [
      "Identify underperforming holdings",
      "Reallocate based on market cycles",
      "Balance risk exposure across sectors",
      "Create long-term, goal-based strategies",
    ],
  },
  {
    title: "Investor Education & Market Awareness",
    intro:
      "True financial growth comes from knowledge. Through webinars, offline workshops, and mentorship, I’ve helped many individuals understand:",
    points: [
      "Price action trading",
      "Technical indicators & patterns",
      "Behavioral finance (common investor biases)",
      "Long-term wealth planning using mutual funds and stocks",
    ],
  },
] as const;

export const PHILOSOPHY = {
  quote:
    "Investing isn’t about predicting the market’s next move — it’s about understanding your place within it.",
  text: "I focus on helping investors build clarity, patience, and discipline by emphasizing long-term perspective, solid preparation, and informed decision-making over short-term speculation.",
  points: [
    "Evidence-based decision-making.",
    "Wealth preservation before wealth creation.",
    "Avoiding unnecessary churn and hype.",
    "Keeping reasonable and practical targets from investments.",
  ],
};

export const CLIENTS = [
  {
    title: "Retail investors looking for structured stock advice",
    text: "Individuals who are actively investing or planning to invest in the stock market, but often lack the time, tools, or expertise to navigate market complexities. These investors benefit from well-researched, actionable insights and a systematic approach to building and managing a portfolio that aligns with their risk appetite and financial goals.",
  },
  {
    title: "Professionals and business owners seeking capital growth",
    text: "Busy professionals, entrepreneurs, and small business owners who may not have the bandwidth to track markets daily but are seeking to grow their surplus capital strategically. They value long-term wealth creation through fundamentally strong investments and appreciate expert guidance that helps their money work harder without requiring their constant attention.",
  },
  {
    title: "New investors needing guidance to start their journey",
    text: "First-time or relatively inexperienced investors who are eager to learn the basics of stock market investing. They are looking for mentorship, clear direction, and a step-by-step approach that demystifies the market, helps avoid common pitfalls, and builds confidence through education and disciplined investing strategies.",
  },
  {
    title: "Clients who prefer no conflict of interest, just pure research",
    text: "Discerning individuals who value transparency and independence in financial advice. These clients seek unbiased, data-backed research that is free from brokerage incentives, commissions, or sales targets — ensuring that every recommendation is based purely on merit and aligned with their best interest.",
  },
];

export const split = (n: string) => `${n.slice(0, 5)} ${n.slice(5)}`;
