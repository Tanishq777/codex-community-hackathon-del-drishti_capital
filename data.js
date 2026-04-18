(function exposeSeedData(root, factory) {
  const seedData = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = seedData;
  }
  if (root) {
    root.SAHAAYA_SEED_DATA = seedData;
  }
})(typeof window !== "undefined" ? window : globalThis, function createSeedData() {
  return {
  campaigns: [
    {
      id: "solar-hostels",
      title: "Solar study rooms for girls' hostels",
      org: "Udaan Learning Trust",
      cause: "Education",
      location: "Barmer, Rajasthan",
      type: ["Donate", "Lend"],
      urgency: "42 days left",
      target: 1800000,
      raised: 1184000,
      donors: 842,
      lenders: 31,
      summary:
        "Convert dim hostel study rooms into solar-powered evening learning spaces for girls in remote blocks.",
      problem:
        "Girls in desert hostels lose study hours during power cuts, especially before board exams.",
      solution:
        "Install solar panels, battery backups, efficient lights, and local maintenance training across 9 hostels.",
      impact: "420 girls get reliable evening study time, with attendance and exam-readiness tracked monthly.",
      usage: [
        ["Solar kits and batteries", 960000],
        ["Installation and safety work", 310000],
        ["Local maintenance training", 180000],
        ["Monitoring and evidence collection", 110000],
      ],
      timeline: ["Site video verified", "Batch 1 procurement", "Installation", "90-day learning update"],
      checks: [
        "Trust deed, PAN, and bank account validated",
        "Authorized signatory ID reviewed",
        "Two school references called",
        "First-site video and geo-tagged photos reviewed",
      ],
      loan: {
        tenure: "12 months",
        interest: "0-2% optional",
        risk: "Repayment depends on hostel partner collections and partner review. This pledge is not guaranteed.",
      },
      updates: [
        {
          title: "First hostel wiring completed",
          date: "Apr 12, 2026",
          body: "The local electrician team completed safe wiring checks in the first hostel and uploaded before/after photos.",
          evidence: "6 photos, 1 invoice, 1 site video",
        },
        {
          title: "Student baseline survey finished",
          date: "Apr 05, 2026",
          body: "Baseline study-hour data is ready, so future updates can show whether evening learning time improved.",
          evidence: "Survey sheet, attendance register",
        },
      ],
    },
    {
      id: "millet-collective",
      title: "Women-led millet processing collective",
      org: "Sakhi Grains Producer Company",
      cause: "Livelihood",
      location: "Dharwad, Karnataka",
      type: ["Donate", "Lend"],
      urgency: "28 days left",
      target: 2400000,
      raised: 1535000,
      donors: 519,
      lenders: 44,
      summary:
        "Help 120 women farmers process, package, and sell millet products with better margins.",
      problem:
        "Women farmers sell raw millet at low prices because they lack shared machinery and market access.",
      solution:
        "Finance a shared processing unit, packaging setup, quality training, and first buyer pilots.",
      impact: "120 women can earn 18-25% higher margins once processing and buyer onboarding stabilize.",
      usage: [
        ["Processing equipment", 1320000],
        ["Packaging and branding", 320000],
        ["Quality training", 210000],
        ["Working capital buffer", 550000],
      ],
      timeline: ["Partner due diligence", "Equipment order", "Buyer pilot", "Repayment update"],
      checks: [
        "Producer-company registration reviewed",
        "Bank and PAN validation completed",
        "Buyer LOIs verified by admin call",
        "Past sales invoices sampled",
      ],
      loan: {
        tenure: "12-18 months",
        interest: "1-3% optional",
        risk: "Repayment relies on buyer orders, seasonal demand, and partner underwriting approval.",
      },
      updates: [
        {
          title: "Buyer pilot moved to sampling",
          date: "Apr 14, 2026",
          body: "Two local retailers accepted sample packs. The collective will publish sales feedback after the pilot.",
          evidence: "Retailer call note, sample photos",
        },
      ],
    },
    {
      id: "mobile-health",
      title: "Mobile health camps for brick-kiln families",
      org: "Sehat Saathi Foundation",
      cause: "Health",
      location: "Bihar and Jharkhand border",
      type: ["Donate"],
      urgency: "19 days left",
      target: 900000,
      raised: 642000,
      donors: 1088,
      lenders: 0,
      summary:
        "Fund recurring health camps, referrals, and medicine kits for migrant worker families.",
      problem:
        "Brick-kiln families miss preventive care because worksites are far from clinics and records do not travel with them.",
      solution:
        "Run mobile camps, maintain digital health cards, and cover referral transport for urgent cases.",
      impact: "3,500 workers and children get basic screening, medicine support, and referral tracking.",
      usage: [
        ["Doctor and nurse camp days", 390000],
        ["Medicine kits", 210000],
        ["Referral transport", 170000],
        ["Digital health cards", 130000],
      ],
      timeline: ["Camp roster verified", "Batch 1 camp", "Referral tracking", "Monthly health digest"],
      checks: [
        "Section 8 registration reviewed",
        "Medical partner MoU checked",
        "Reference call with local panchayat completed",
        "Past camp reports sampled",
      ],
      loan: null,
      updates: [
        {
          title: "Camp calendar published",
          date: "Apr 09, 2026",
          body: "The first four worksites are scheduled and the medical partner has confirmed staffing.",
          evidence: "Camp calendar, partner confirmation",
        },
      ],
    },
    {
      id: "cool-roofs",
      title: "Cool roofs for heat-stressed urban homes",
      org: "Tapman Climate Lab",
      cause: "Climate",
      location: "Ahmedabad, Gujarat",
      type: ["Donate", "Lend"],
      urgency: "35 days left",
      target: 1500000,
      raised: 690000,
      donors: 276,
      lenders: 18,
      summary:
        "Paint reflective roofs and monitor indoor temperature reductions in low-income neighborhoods.",
      problem:
        "Heat waves make tin and concrete homes unsafe, especially for elderly residents and children.",
      solution:
        "Train local crews, apply reflective coating, and share temperature proof after each cluster is completed.",
      impact: "650 homes can reduce indoor heat exposure with before/after temperature evidence.",
      usage: [
        ["Reflective coating material", 720000],
        ["Crew training and wages", 430000],
        ["Temperature sensors", 180000],
        ["Community coordination", 170000],
      ],
      timeline: ["Cluster mapping", "Material purchase", "Roof application", "Temperature proof update"],
      checks: [
        "Social enterprise incorporation reviewed",
        "Bank and signatory checks completed",
        "Municipal reference verified",
        "Pilot temperature report sampled",
      ],
      loan: {
        tenure: "6-12 months",
        interest: "0-2% optional",
        risk: "Repayment depends on institutional sponsor reimbursements and partner approval.",
      },
      updates: [
        {
          title: "Pilot homes mapped",
          date: "Apr 11, 2026",
          body: "The first 90 homes were mapped with consent. Roof condition photos are available for admin review.",
          evidence: "Geo-tagged photos, consent sheet",
        },
      ],
    },
  ],
  adminOrganizations: [
    {
      id: "tapman-review",
      name: "Tapman Climate Lab",
      status: "Ready for approval",
      notes: "PAN, bank, signatory, and municipal reference complete.",
      canApprove: true,
    },
    {
      id: "jal-school",
      name: "Jal School Access Trust",
      status: "Needs changes",
      notes: "Missing first-site video and trustee address proof.",
      canApprove: false,
    },
    {
      id: "sehat-review",
      name: "Sehat Saathi Foundation",
      status: "Reference pending",
      notes: "One partner reference call still open.",
      canApprove: false,
    },
  ],
  };
});
