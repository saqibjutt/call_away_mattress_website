/* Call Away Mattress catalog.
 * This file is the single source of product data for the static site.
 * To go dynamic, serve the same shape from an API and update assets/js/api.js.
 */
window.CAM_CATALOG = {
  "currency": "CAD",
  "sizes": [
    {
      "id": "twin",
      "label": "Twin",
      "inches": [
        38,
        75
      ],
      "cm": [
        97,
        191
      ],
      "note": "Kids' rooms, bunk beds, daybeds"
    },
    {
      "id": "twin-xl",
      "label": "Twin XL",
      "inches": [
        38,
        80
      ],
      "cm": [
        97,
        203
      ],
      "note": "Taller teens, dorms, split-king setups"
    },
    {
      "id": "double",
      "label": "Double / Full",
      "inches": [
        54,
        75
      ],
      "cm": [
        137,
        191
      ],
      "note": "Single adults, guest rooms"
    },
    {
      "id": "queen",
      "label": "Queen",
      "inches": [
        60,
        80
      ],
      "cm": [
        152,
        203
      ],
      "note": "Most popular for couples"
    },
    {
      "id": "king",
      "label": "King",
      "inches": [
        76,
        80
      ],
      "cm": [
        193,
        203
      ],
      "note": "Couples who want extra space"
    },
    {
      "id": "cal-king",
      "label": "California King",
      "inches": [
        72,
        84
      ],
      "cm": [
        183,
        213
      ],
      "note": "Tall sleepers, longer rooms"
    }
  ],
  "provinces": [
    {
      "code": "AB",
      "name": "Alberta",
      "taxes": [
        {
          "label": "GST 5%",
          "rate": 0.05
        }
      ]
    },
    {
      "code": "BC",
      "name": "British Columbia",
      "taxes": [
        {
          "label": "GST 5%",
          "rate": 0.05
        },
        {
          "label": "PST 7%",
          "rate": 0.07
        }
      ]
    },
    {
      "code": "MB",
      "name": "Manitoba",
      "taxes": [
        {
          "label": "GST 5%",
          "rate": 0.05
        },
        {
          "label": "PST 7%",
          "rate": 0.07
        }
      ]
    },
    {
      "code": "NB",
      "name": "New Brunswick",
      "taxes": [
        {
          "label": "HST 15%",
          "rate": 0.15
        }
      ]
    },
    {
      "code": "NL",
      "name": "Newfoundland and Labrador",
      "taxes": [
        {
          "label": "HST 15%",
          "rate": 0.15
        }
      ]
    },
    {
      "code": "NS",
      "name": "Nova Scotia",
      "taxes": [
        {
          "label": "HST 14%",
          "rate": 0.14
        }
      ]
    },
    {
      "code": "NT",
      "name": "Northwest Territories",
      "taxes": [
        {
          "label": "GST 5%",
          "rate": 0.05
        }
      ]
    },
    {
      "code": "NU",
      "name": "Nunavut",
      "taxes": [
        {
          "label": "GST 5%",
          "rate": 0.05
        }
      ]
    },
    {
      "code": "ON",
      "name": "Ontario",
      "taxes": [
        {
          "label": "HST 13%",
          "rate": 0.13
        }
      ]
    },
    {
      "code": "PE",
      "name": "Prince Edward Island",
      "taxes": [
        {
          "label": "HST 15%",
          "rate": 0.15
        }
      ]
    },
    {
      "code": "QC",
      "name": "Quebec",
      "taxes": [
        {
          "label": "GST 5%",
          "rate": 0.05
        },
        {
          "label": "QST 9.975%",
          "rate": 0.09975
        }
      ]
    },
    {
      "code": "SK",
      "name": "Saskatchewan",
      "taxes": [
        {
          "label": "GST 5%",
          "rate": 0.05
        },
        {
          "label": "PST 6%",
          "rate": 0.06
        }
      ]
    },
    {
      "code": "YT",
      "name": "Yukon",
      "taxes": [
        {
          "label": "GST 5%",
          "rate": 0.05
        }
      ]
    }
  ],
  "shipping": {
    "standardFee": 79,
    "whiteGlove": 149,
    "removal": 59,
    "remoteSurcharge": {
      "NT": 150,
      "NU": 250,
      "YT": 150
    }
  },
  "promoCodes": {
    "SLEEP10": {
      "type": "percent",
      "value": 10,
      "label": "10% off"
    },
    "WELCOME50": {
      "type": "amount",
      "value": 50,
      "label": "$50 off",
      "min": 500
    }
  },
  "products": [
    {
      "id": "cloud-nine-hybrid",
      "type": "mattress",
      "name": "Cloud Nine Hybrid",
      "tagline": "Pocket coils under plush cooling foam",
      "description": "The Cloud Nine Hybrid is a 13 inch hybrid mattress with a medium-firm feel (6/10). Pocket coils under plush cooling foam. Built for Canadian homes and delivered to your door.",
      "category": "Hybrid",
      "firmness": 6,
      "firmnessLabel": "Medium-firm",
      "firmnessGroup": "medium-firm",
      "materials": [
        "Hybrid",
        "Pocket coil",
        "Gel memory foam"
      ],
      "style": null,
      "height": 13,
      "features": [
        "1,024 individually wrapped coils",
        "Gel-infused memory foam comfort layer",
        "Reinforced edge support",
        "Breathable knit cover"
      ],
      "specs": {
        "Height": "13 in",
        "Feel": "Medium-firm (6/10)",
        "Construction": "Hybrid, Pocket coil, Gel memory foam",
        "Cover": "Removable, breathable knit",
        "Warranty": "10 years, made for Canada",
        "Ships": "Compressed in a box or white glove"
      },
      "rating": 4.8,
      "reviewCount": 1284,
      "badge": "Best seller",
      "colors": {
        "base": "#f4efe6",
        "accent": "#3b5b8c",
        "trim": "#c8d3e6"
      },
      "sizes": [
        "twin",
        "twin-xl",
        "double",
        "queen",
        "king",
        "cal-king"
      ],
      "prices": {
        "twin": 899,
        "twin-xl": 989,
        "double": 1259,
        "queen": 1499,
        "king": 1859,
        "cal-king": 1919
      },
      "compareAt": {
        "twin": 1119,
        "twin-xl": 1239,
        "double": 1569,
        "queen": 1869,
        "king": 2319,
        "cal-king": 2399
      },
      "options": [
        {
          "id": "feel",
          "label": "Feel",
          "type": "choice",
          "choices": [
            {
              "id": "medium",
              "label": "Medium",
              "price": 0
            },
            {
              "id": "medium-firm",
              "label": "Medium-firm",
              "price": 0
            },
            {
              "id": "firm",
              "label": "Firm",
              "price": 0
            }
          ]
        },
        {
          "id": "protector",
          "label": "Waterproof mattress protector",
          "type": "toggle",
          "choices": [
            {
              "id": "no",
              "label": "No thanks",
              "price": 0
            },
            {
              "id": "yes",
              "label": "Add protector",
              "price": 79
            }
          ]
        },
        {
          "id": "pillows",
          "label": "Cooling pillows (pair)",
          "type": "toggle",
          "choices": [
            {
              "id": "no",
              "label": "No thanks",
              "price": 0
            },
            {
              "id": "yes",
              "label": "Add 2 pillows",
              "price": 99
            }
          ]
        },
        {
          "id": "foundation",
          "label": "Foundation",
          "type": "choice",
          "choices": [
            {
              "id": "none",
              "label": "None",
              "price": 0
            },
            {
              "id": "box",
              "label": "Box spring, 9 in",
              "price": 189
            },
            {
              "id": "low",
              "label": "Low-profile foundation, 5 in",
              "price": 169
            },
            {
              "id": "adjustable",
              "label": "Adjustable power base",
              "price": 899
            }
          ]
        }
      ],
      "inStock": true,
      "warrantyYears": 10,
      "images": [],
      "arModel": {
        "on": true,
        "source": "auto",
        "mattress": {
          "topStyle": "euro",
          "topIn": 3
        },
        "tex": {
          "main": "assets/img/ar/knit-grey.jpg",
          "top": "assets/img/ar/quilt-wave.jpg"
        },
        "tileCm": 40
      }
    },
    {
      "id": "northern-rest-memory",
      "type": "mattress",
      "name": "Northern Rest Memory Foam",
      "tagline": "Deep, pressure-relieving hug",
      "description": "The Northern Rest Memory Foam is a 12 inch memory foam mattress with a medium-soft feel (4/10). Deep, pressure-relieving hug. Built for Canadian homes and delivered to your door.",
      "category": "Memory foam",
      "firmness": 4,
      "firmnessLabel": "Medium-soft",
      "firmnessGroup": "soft",
      "materials": [
        "Memory foam",
        "Gel memory foam"
      ],
      "style": null,
      "height": 12,
      "features": [
        "4 in adaptive memory foam",
        "Copper-gel cooling infusion",
        "Motion isolation for couples",
        "CertiPUR-US certified foams"
      ],
      "specs": {
        "Height": "12 in",
        "Feel": "Medium-soft (4/10)",
        "Construction": "Memory foam, Gel memory foam",
        "Cover": "Removable, breathable knit",
        "Warranty": "10 years, made for Canada",
        "Ships": "Compressed in a box or white glove"
      },
      "rating": 4.6,
      "reviewCount": 862,
      "badge": null,
      "colors": {
        "base": "#f2f1ee",
        "accent": "#6b7fa6",
        "trim": "#d9dde8"
      },
      "sizes": [
        "twin",
        "twin-xl",
        "double",
        "queen",
        "king",
        "cal-king"
      ],
      "prices": {
        "twin": 659,
        "twin-xl": 729,
        "double": 919,
        "queen": 1099,
        "king": 1359,
        "cal-king": 1409
      },
      "compareAt": {
        "twin": 789,
        "twin-xl": 869,
        "double": 1099,
        "queen": 1319,
        "king": 1629,
        "cal-king": 1689
      },
      "options": [
        {
          "id": "protector",
          "label": "Waterproof mattress protector",
          "type": "toggle",
          "choices": [
            {
              "id": "no",
              "label": "No thanks",
              "price": 0
            },
            {
              "id": "yes",
              "label": "Add protector",
              "price": 79
            }
          ]
        },
        {
          "id": "pillows",
          "label": "Cooling pillows (pair)",
          "type": "toggle",
          "choices": [
            {
              "id": "no",
              "label": "No thanks",
              "price": 0
            },
            {
              "id": "yes",
              "label": "Add 2 pillows",
              "price": 99
            }
          ]
        },
        {
          "id": "foundation",
          "label": "Foundation",
          "type": "choice",
          "choices": [
            {
              "id": "none",
              "label": "None",
              "price": 0
            },
            {
              "id": "box",
              "label": "Box spring, 9 in",
              "price": 189
            },
            {
              "id": "low",
              "label": "Low-profile foundation, 5 in",
              "price": 169
            },
            {
              "id": "adjustable",
              "label": "Adjustable power base",
              "price": 899
            }
          ]
        }
      ],
      "inStock": true,
      "warrantyYears": 10,
      "images": [],
      "arModel": {
        "on": true,
        "source": "auto",
        "mattress": {
          "topStyle": "tight",
          "topIn": 2.5
        },
        "tex": {
          "main": "assets/img/ar/knit-white.jpg",
          "top": "assets/img/ar/quilt-square.jpg"
        },
        "tileCm": 40
      }
    },
    {
      "id": "maple-latex-natural",
      "type": "mattress",
      "name": "Maple Natural Latex",
      "tagline": "Responsive, natural and breathable",
      "description": "The Maple Natural Latex is a 10 inch latex mattress with a medium-firm feel (7/10). Responsive, natural and breathable. Built for Canadian homes and delivered to your door.",
      "category": "Latex",
      "firmness": 7,
      "firmnessLabel": "Medium-firm",
      "firmnessGroup": "medium-firm",
      "materials": [
        "Latex",
        "Organic cotton"
      ],
      "style": null,
      "height": 10,
      "features": [
        "100% natural Talalay latex",
        "Organic cotton and wool cover",
        "Naturally cooling open-cell structure",
        "Zoned support for hips and shoulders"
      ],
      "specs": {
        "Height": "10 in",
        "Feel": "Medium-firm (7/10)",
        "Construction": "Latex, Organic cotton",
        "Cover": "Removable, breathable knit",
        "Warranty": "10 years, made for Canada",
        "Ships": "Compressed in a box or white glove"
      },
      "rating": 4.9,
      "reviewCount": 341,
      "badge": "Eco pick",
      "colors": {
        "base": "#f6f1e4",
        "accent": "#5f8a6b",
        "trim": "#dfe8d8"
      },
      "sizes": [
        "twin",
        "twin-xl",
        "double",
        "queen",
        "king",
        "cal-king"
      ],
      "prices": {
        "twin": 1319,
        "twin-xl": 1449,
        "double": 1849,
        "queen": 2199,
        "king": 2729,
        "cal-king": 2809
      },
      "compareAt": {
        "twin": 1519,
        "twin-xl": 1669,
        "double": 2129,
        "queen": 2529,
        "king": 3139,
        "cal-king": 3229
      },
      "options": [
        {
          "id": "feel",
          "label": "Feel",
          "type": "choice",
          "choices": [
            {
              "id": "medium",
              "label": "Medium",
              "price": 0
            },
            {
              "id": "medium-firm",
              "label": "Medium-firm",
              "price": 0
            },
            {
              "id": "firm",
              "label": "Firm",
              "price": 0
            }
          ]
        },
        {
          "id": "protector",
          "label": "Waterproof mattress protector",
          "type": "toggle",
          "choices": [
            {
              "id": "no",
              "label": "No thanks",
              "price": 0
            },
            {
              "id": "yes",
              "label": "Add protector",
              "price": 79
            }
          ]
        },
        {
          "id": "pillows",
          "label": "Cooling pillows (pair)",
          "type": "toggle",
          "choices": [
            {
              "id": "no",
              "label": "No thanks",
              "price": 0
            },
            {
              "id": "yes",
              "label": "Add 2 pillows",
              "price": 99
            }
          ]
        },
        {
          "id": "foundation",
          "label": "Foundation",
          "type": "choice",
          "choices": [
            {
              "id": "none",
              "label": "None",
              "price": 0
            },
            {
              "id": "box",
              "label": "Box spring, 9 in",
              "price": 189
            },
            {
              "id": "low",
              "label": "Low-profile foundation, 5 in",
              "price": 169
            },
            {
              "id": "adjustable",
              "label": "Adjustable power base",
              "price": 899
            }
          ]
        }
      ],
      "inStock": true,
      "warrantyYears": 10,
      "images": [],
      "arModel": {
        "on": true,
        "source": "auto",
        "mattress": {
          "topStyle": "tight",
          "topIn": 2
        },
        "tex": {
          "main": "assets/img/ar/organic-cotton.jpg",
          "top": "assets/img/ar/quilt-square.jpg"
        },
        "tileCm": 40
      }
    },
    {
      "id": "true-north-firm",
      "type": "mattress",
      "name": "True North Firm",
      "tagline": "Strong, flat support for back and stomach sleepers",
      "description": "The True North Firm is a 11 inch innerspring mattress with a firm feel (8/10). Strong, flat support for back and stomach sleepers. Built for Canadian homes and delivered to your door.",
      "category": "Innerspring",
      "firmness": 8,
      "firmnessLabel": "Firm",
      "firmnessGroup": "firm",
      "materials": [
        "Innerspring",
        "Pocket coil"
      ],
      "style": null,
      "height": 11,
      "features": [
        "Tempered steel coil core",
        "High-density support foam",
        "Quilted pillow-top-free design",
        "Great value"
      ],
      "specs": {
        "Height": "11 in",
        "Feel": "Firm (8/10)",
        "Construction": "Innerspring, Pocket coil",
        "Cover": "Removable, breathable knit",
        "Warranty": "10 years, made for Canada",
        "Ships": "Compressed in a box or white glove"
      },
      "rating": 4.5,
      "reviewCount": 517,
      "badge": null,
      "colors": {
        "base": "#efede8",
        "accent": "#1d2b4f",
        "trim": "#cfd5e2"
      },
      "sizes": [
        "twin",
        "twin-xl",
        "double",
        "queen",
        "king",
        "cal-king"
      ],
      "prices": {
        "twin": 539,
        "twin-xl": 589,
        "double": 759,
        "queen": 899,
        "king": 1109,
        "cal-king": 1149
      },
      "compareAt": {
        "twin": 649,
        "twin-xl": 709,
        "double": 909,
        "queen": 1079,
        "king": 1329,
        "cal-king": 1379
      },
      "options": [
        {
          "id": "protector",
          "label": "Waterproof mattress protector",
          "type": "toggle",
          "choices": [
            {
              "id": "no",
              "label": "No thanks",
              "price": 0
            },
            {
              "id": "yes",
              "label": "Add protector",
              "price": 79
            }
          ]
        },
        {
          "id": "pillows",
          "label": "Cooling pillows (pair)",
          "type": "toggle",
          "choices": [
            {
              "id": "no",
              "label": "No thanks",
              "price": 0
            },
            {
              "id": "yes",
              "label": "Add 2 pillows",
              "price": 99
            }
          ]
        },
        {
          "id": "foundation",
          "label": "Foundation",
          "type": "choice",
          "choices": [
            {
              "id": "none",
              "label": "None",
              "price": 0
            },
            {
              "id": "box",
              "label": "Box spring, 9 in",
              "price": 189
            },
            {
              "id": "low",
              "label": "Low-profile foundation, 5 in",
              "price": 169
            },
            {
              "id": "adjustable",
              "label": "Adjustable power base",
              "price": 899
            }
          ]
        }
      ],
      "inStock": true,
      "warrantyYears": 10,
      "images": [],
      "arModel": {
        "on": true,
        "source": "auto",
        "mattress": {
          "topStyle": "tight",
          "topIn": 2
        },
        "tex": {
          "main": "assets/img/ar/knit-white.jpg",
          "top": "assets/img/ar/quilt-diamond.jpg"
        },
        "tileCm": 40
      }
    },
    {
      "id": "aurora-pillow-top",
      "type": "mattress",
      "name": "Aurora Pillow Top",
      "tagline": "Hotel-style softness with coil support",
      "description": "The Aurora Pillow Top is a 15 inch hybrid mattress with a soft feel (3/10). Hotel-style softness with coil support. Built for Canadian homes and delivered to your door.",
      "category": "Hybrid",
      "firmness": 3,
      "firmnessLabel": "Soft",
      "firmnessGroup": "soft",
      "materials": [
        "Hybrid",
        "Pocket coil",
        "Pillow top"
      ],
      "style": null,
      "height": 15,
      "features": [
        "2 in Euro pillow top",
        "Micro-coil comfort layer",
        "Edge-to-edge support",
        "Hand-tufted cover"
      ],
      "specs": {
        "Height": "15 in",
        "Feel": "Soft (3/10)",
        "Construction": "Hybrid, Pocket coil, Pillow top",
        "Cover": "Removable, breathable knit",
        "Warranty": "10 years, made for Canada",
        "Ships": "Compressed in a box or white glove"
      },
      "rating": 4.7,
      "reviewCount": 698,
      "badge": "Luxury",
      "colors": {
        "base": "#faf6ef",
        "accent": "#a7674d",
        "trim": "#ecd9cf"
      },
      "sizes": [
        "twin",
        "twin-xl",
        "double",
        "queen",
        "king",
        "cal-king"
      ],
      "prices": {
        "twin": 1079,
        "twin-xl": 1189,
        "double": 1509,
        "queen": 1799,
        "king": 2229,
        "cal-king": 2299
      },
      "compareAt": {
        "twin": 1349,
        "twin-xl": 1489,
        "double": 1889,
        "queen": 2249,
        "king": 2789,
        "cal-king": 2869
      },
      "options": [
        {
          "id": "protector",
          "label": "Waterproof mattress protector",
          "type": "toggle",
          "choices": [
            {
              "id": "no",
              "label": "No thanks",
              "price": 0
            },
            {
              "id": "yes",
              "label": "Add protector",
              "price": 79
            }
          ]
        },
        {
          "id": "pillows",
          "label": "Cooling pillows (pair)",
          "type": "toggle",
          "choices": [
            {
              "id": "no",
              "label": "No thanks",
              "price": 0
            },
            {
              "id": "yes",
              "label": "Add 2 pillows",
              "price": 99
            }
          ]
        },
        {
          "id": "foundation",
          "label": "Foundation",
          "type": "choice",
          "choices": [
            {
              "id": "none",
              "label": "None",
              "price": 0
            },
            {
              "id": "box",
              "label": "Box spring, 9 in",
              "price": 189
            },
            {
              "id": "low",
              "label": "Low-profile foundation, 5 in",
              "price": 169
            },
            {
              "id": "adjustable",
              "label": "Adjustable power base",
              "price": 899
            }
          ]
        }
      ],
      "inStock": true,
      "warrantyYears": 10,
      "images": [],
      "arModel": {
        "on": true,
        "source": "auto",
        "mattress": {
          "topStyle": "pillow",
          "topIn": 4
        },
        "tex": {
          "main": "assets/img/ar/knit-white.jpg",
          "top": "assets/img/ar/quilt-pillow.jpg"
        },
        "tileCm": 40
      }
    },
    {
      "id": "frost-cool-gel",
      "type": "mattress",
      "name": "FrostCool Gel",
      "tagline": "For hot sleepers who want a cooler night",
      "description": "The FrostCool Gel is a 12 inch memory foam mattress with a medium feel (5/10). For hot sleepers who want a cooler night. Built for Canadian homes and delivered to your door.",
      "category": "Memory foam",
      "firmness": 5,
      "firmnessLabel": "Medium",
      "firmnessGroup": "medium",
      "materials": [
        "Gel memory foam",
        "Memory foam"
      ],
      "style": null,
      "height": 12,
      "features": [
        "Phase-change cooling cover",
        "Graphite and gel infused foam",
        "Airflow channels",
        "Medium feel that suits most sleepers"
      ],
      "specs": {
        "Height": "12 in",
        "Feel": "Medium (5/10)",
        "Construction": "Gel memory foam, Memory foam",
        "Cover": "Removable, breathable knit",
        "Warranty": "10 years, made for Canada",
        "Ships": "Compressed in a box or white glove"
      },
      "rating": 4.6,
      "reviewCount": 433,
      "badge": "Sleeps cool",
      "colors": {
        "base": "#f0f5f8",
        "accent": "#3c8dad",
        "trim": "#d2e6ee"
      },
      "sizes": [
        "twin",
        "twin-xl",
        "double",
        "queen",
        "king",
        "cal-king"
      ],
      "prices": {
        "twin": 779,
        "twin-xl": 859,
        "double": 1089,
        "queen": 1299,
        "king": 1609,
        "cal-king": 1659
      },
      "compareAt": {
        "twin": 929,
        "twin-xl": 1029,
        "double": 1309,
        "queen": 1559,
        "king": 1929,
        "cal-king": 1989
      },
      "options": [
        {
          "id": "protector",
          "label": "Waterproof mattress protector",
          "type": "toggle",
          "choices": [
            {
              "id": "no",
              "label": "No thanks",
              "price": 0
            },
            {
              "id": "yes",
              "label": "Add protector",
              "price": 79
            }
          ]
        },
        {
          "id": "pillows",
          "label": "Cooling pillows (pair)",
          "type": "toggle",
          "choices": [
            {
              "id": "no",
              "label": "No thanks",
              "price": 0
            },
            {
              "id": "yes",
              "label": "Add 2 pillows",
              "price": 99
            }
          ]
        },
        {
          "id": "foundation",
          "label": "Foundation",
          "type": "choice",
          "choices": [
            {
              "id": "none",
              "label": "None",
              "price": 0
            },
            {
              "id": "box",
              "label": "Box spring, 9 in",
              "price": 189
            },
            {
              "id": "low",
              "label": "Low-profile foundation, 5 in",
              "price": 169
            },
            {
              "id": "adjustable",
              "label": "Adjustable power base",
              "price": 899
            }
          ]
        }
      ],
      "inStock": true,
      "warrantyYears": 10,
      "images": [],
      "arModel": {
        "on": true,
        "source": "auto",
        "mattress": {
          "topStyle": "tight",
          "topIn": 2.5
        },
        "tex": {
          "main": "assets/img/ar/knit-grey.jpg",
          "top": "assets/img/ar/quilt-wave.jpg"
        },
        "tileCm": 40
      }
    },
    {
      "id": "little-dreamer-kids",
      "type": "mattress",
      "name": "Little Dreamer Kids",
      "tagline": "Supportive, reversible mattress for growing kids",
      "description": "The Little Dreamer Kids is a 8 inch kids mattress with a medium-firm feel (6/10). Supportive, reversible mattress for growing kids. Built for Canadian homes and delivered to your door.",
      "category": "Kids",
      "firmness": 6,
      "firmnessLabel": "Medium-firm",
      "firmnessGroup": "medium-firm",
      "materials": [
        "Memory foam",
        "Pocket coil",
        "Hybrid"
      ],
      "style": null,
      "height": 8,
      "features": [
        "Flippable: firmer side for little ones, softer side as they grow",
        "Waterproof, washable cover",
        "Low-VOC foams",
        "Fits bunk beds"
      ],
      "specs": {
        "Height": "8 in",
        "Feel": "Medium-firm (6/10)",
        "Construction": "Memory foam, Pocket coil, Hybrid",
        "Cover": "Removable, breathable knit",
        "Warranty": "10 years, made for Canada",
        "Ships": "Compressed in a box or white glove"
      },
      "rating": 4.8,
      "reviewCount": 211,
      "badge": "For kids",
      "colors": {
        "base": "#fbf7ee",
        "accent": "#e0a33d",
        "trim": "#f6e3bd"
      },
      "sizes": [
        "twin",
        "twin-xl",
        "double"
      ],
      "prices": {
        "twin": 419,
        "twin-xl": 459,
        "double": 589
      },
      "compareAt": {
        "twin": 479,
        "twin-xl": 529,
        "double": 679
      },
      "options": [
        {
          "id": "protector",
          "label": "Waterproof mattress protector",
          "type": "toggle",
          "choices": [
            {
              "id": "no",
              "label": "No thanks",
              "price": 0
            },
            {
              "id": "yes",
              "label": "Add protector",
              "price": 79
            }
          ]
        },
        {
          "id": "pillows",
          "label": "Cooling pillows (pair)",
          "type": "toggle",
          "choices": [
            {
              "id": "no",
              "label": "No thanks",
              "price": 0
            },
            {
              "id": "yes",
              "label": "Add 2 pillows",
              "price": 99
            }
          ]
        },
        {
          "id": "foundation",
          "label": "Foundation",
          "type": "choice",
          "choices": [
            {
              "id": "none",
              "label": "None",
              "price": 0
            },
            {
              "id": "box",
              "label": "Box spring, 9 in",
              "price": 189
            },
            {
              "id": "low",
              "label": "Low-profile foundation, 5 in",
              "price": 169
            },
            {
              "id": "adjustable",
              "label": "Adjustable power base",
              "price": 899
            }
          ]
        }
      ],
      "inStock": true,
      "warrantyYears": 10,
      "images": [],
      "arModel": {
        "on": true,
        "source": "auto",
        "mattress": {
          "topStyle": "tight",
          "topIn": 1.5
        },
        "tex": {
          "main": "assets/img/ar/knit-white.jpg",
          "top": "assets/img/ar/quilt-square.jpg"
        },
        "tileCm": 40
      }
    },
    {
      "id": "harbour-hybrid-plus",
      "type": "mattress",
      "name": "Harbour Hybrid Plus",
      "tagline": "Zoned coils and latex for all-night relief",
      "description": "The Harbour Hybrid Plus is a 14 inch hybrid mattress with a medium-firm feel (6/10). Zoned coils and latex for all-night relief. Built for Canadian homes and delivered to your door.",
      "category": "Hybrid",
      "firmness": 6,
      "firmnessLabel": "Medium-firm",
      "firmnessGroup": "medium-firm",
      "materials": [
        "Hybrid",
        "Latex",
        "Pocket coil"
      ],
      "style": null,
      "height": 14,
      "features": [
        "7-zone pocket coil unit",
        "Natural latex comfort layer",
        "Lumbar support zone",
        "Breathable Tencel cover"
      ],
      "specs": {
        "Height": "14 in",
        "Feel": "Medium-firm (6/10)",
        "Construction": "Hybrid, Latex, Pocket coil",
        "Cover": "Removable, breathable knit",
        "Warranty": "10 years, made for Canada",
        "Ships": "Compressed in a box or white glove"
      },
      "rating": 4.8,
      "reviewCount": 389,
      "badge": null,
      "colors": {
        "base": "#f3efe9",
        "accent": "#2f6f73",
        "trim": "#cfe3e1"
      },
      "sizes": [
        "twin",
        "twin-xl",
        "double",
        "queen",
        "king",
        "cal-king"
      ],
      "prices": {
        "twin": 1199,
        "twin-xl": 1319,
        "double": 1679,
        "queen": 1999,
        "king": 2479,
        "cal-king": 2559
      },
      "compareAt": {
        "twin": 1439,
        "twin-xl": 1579,
        "double": 2009,
        "queen": 2399,
        "king": 2969,
        "cal-king": 3069
      },
      "options": [
        {
          "id": "protector",
          "label": "Waterproof mattress protector",
          "type": "toggle",
          "choices": [
            {
              "id": "no",
              "label": "No thanks",
              "price": 0
            },
            {
              "id": "yes",
              "label": "Add protector",
              "price": 79
            }
          ]
        },
        {
          "id": "pillows",
          "label": "Cooling pillows (pair)",
          "type": "toggle",
          "choices": [
            {
              "id": "no",
              "label": "No thanks",
              "price": 0
            },
            {
              "id": "yes",
              "label": "Add 2 pillows",
              "price": 99
            }
          ]
        },
        {
          "id": "foundation",
          "label": "Foundation",
          "type": "choice",
          "choices": [
            {
              "id": "none",
              "label": "None",
              "price": 0
            },
            {
              "id": "box",
              "label": "Box spring, 9 in",
              "price": 189
            },
            {
              "id": "low",
              "label": "Low-profile foundation, 5 in",
              "price": 169
            },
            {
              "id": "adjustable",
              "label": "Adjustable power base",
              "price": 899
            }
          ]
        }
      ],
      "inStock": true,
      "warrantyYears": 10,
      "images": [],
      "arModel": {
        "on": true,
        "source": "auto",
        "mattress": {
          "topStyle": "euro",
          "topIn": 3
        },
        "tex": {
          "main": "assets/img/ar/knit-grey.jpg",
          "top": "assets/img/ar/quilt-diamond.jpg"
        },
        "tileCm": 40
      }
    },
    {
      "id": "essential-foam",
      "type": "mattress",
      "name": "Essential Foam",
      "tagline": "Smart, simple comfort at an easy price",
      "description": "The Essential Foam is a 10 inch memory foam mattress with a medium-firm feel (6/10). Smart, simple comfort at an easy price. Built for Canadian homes and delivered to your door.",
      "category": "Memory foam",
      "firmness": 6,
      "firmnessLabel": "Medium-firm",
      "firmnessGroup": "medium-firm",
      "materials": [
        "Memory foam"
      ],
      "style": null,
      "height": 10,
      "features": [
        "Supportive base foam",
        "Comfort memory foam layer",
        "Removable zip cover",
        "Ships rolled in a box"
      ],
      "specs": {
        "Height": "10 in",
        "Feel": "Medium-firm (6/10)",
        "Construction": "Memory foam",
        "Cover": "Removable, breathable knit",
        "Warranty": "10 years, made for Canada",
        "Ships": "Compressed in a box or white glove"
      },
      "rating": 4.3,
      "reviewCount": 974,
      "badge": "Great value",
      "colors": {
        "base": "#f1f0ec",
        "accent": "#7a869a",
        "trim": "#dee1e7"
      },
      "sizes": [
        "twin",
        "twin-xl",
        "double",
        "queen",
        "king",
        "cal-king"
      ],
      "prices": {
        "twin": 359,
        "twin-xl": 399,
        "double": 499,
        "queen": 599,
        "king": 739,
        "cal-king": 769
      },
      "compareAt": {
        "twin": 429,
        "twin-xl": 479,
        "double": 599,
        "queen": 719,
        "king": 889,
        "cal-king": 919
      },
      "options": [
        {
          "id": "protector",
          "label": "Waterproof mattress protector",
          "type": "toggle",
          "choices": [
            {
              "id": "no",
              "label": "No thanks",
              "price": 0
            },
            {
              "id": "yes",
              "label": "Add protector",
              "price": 79
            }
          ]
        },
        {
          "id": "pillows",
          "label": "Cooling pillows (pair)",
          "type": "toggle",
          "choices": [
            {
              "id": "no",
              "label": "No thanks",
              "price": 0
            },
            {
              "id": "yes",
              "label": "Add 2 pillows",
              "price": 99
            }
          ]
        },
        {
          "id": "foundation",
          "label": "Foundation",
          "type": "choice",
          "choices": [
            {
              "id": "none",
              "label": "None",
              "price": 0
            },
            {
              "id": "box",
              "label": "Box spring, 9 in",
              "price": 189
            },
            {
              "id": "low",
              "label": "Low-profile foundation, 5 in",
              "price": 169
            },
            {
              "id": "adjustable",
              "label": "Adjustable power base",
              "price": 899
            }
          ]
        }
      ],
      "inStock": true,
      "warrantyYears": 10,
      "images": [],
      "arModel": {
        "on": true,
        "source": "auto",
        "mattress": {
          "topStyle": "tight",
          "topIn": 1.5
        },
        "tex": {
          "main": "assets/img/ar/knit-white.jpg",
          "top": "assets/img/ar/quilt-square.jpg"
        },
        "tileCm": 40
      }
    },
    {
      "id": "lakeview-euro-top",
      "type": "mattress",
      "name": "Lakeview Euro Top",
      "tagline": "Plush feel, sturdy coil core",
      "description": "The Lakeview Euro Top is a 14 inch innerspring mattress with a medium-soft feel (4/10). Plush feel, sturdy coil core. Built for Canadian homes and delivered to your door.",
      "category": "Innerspring",
      "firmness": 4,
      "firmnessLabel": "Medium-soft",
      "firmnessGroup": "soft",
      "materials": [
        "Innerspring",
        "Pillow top"
      ],
      "style": null,
      "height": 14,
      "features": [
        "Continuous coil support",
        "Quilted Euro top",
        "Firm perimeter",
        "Two-sided handles"
      ],
      "specs": {
        "Height": "14 in",
        "Feel": "Medium-soft (4/10)",
        "Construction": "Innerspring, Pillow top",
        "Cover": "Removable, breathable knit",
        "Warranty": "10 years, made for Canada",
        "Ships": "Compressed in a box or white glove"
      },
      "rating": 4.4,
      "reviewCount": 305,
      "badge": null,
      "colors": {
        "base": "#f7f2ea",
        "accent": "#8a5a8c",
        "trim": "#e6d8e7"
      },
      "sizes": [
        "twin",
        "twin-xl",
        "double",
        "queen",
        "king",
        "cal-king"
      ],
      "prices": {
        "twin": 719,
        "twin-xl": 789,
        "double": 1009,
        "queen": 1199,
        "king": 1489,
        "cal-king": 1529
      },
      "compareAt": {
        "twin": 859,
        "twin-xl": 949,
        "double": 1209,
        "queen": 1439,
        "king": 1789,
        "cal-king": 1829
      },
      "options": [
        {
          "id": "protector",
          "label": "Waterproof mattress protector",
          "type": "toggle",
          "choices": [
            {
              "id": "no",
              "label": "No thanks",
              "price": 0
            },
            {
              "id": "yes",
              "label": "Add protector",
              "price": 79
            }
          ]
        },
        {
          "id": "pillows",
          "label": "Cooling pillows (pair)",
          "type": "toggle",
          "choices": [
            {
              "id": "no",
              "label": "No thanks",
              "price": 0
            },
            {
              "id": "yes",
              "label": "Add 2 pillows",
              "price": 99
            }
          ]
        },
        {
          "id": "foundation",
          "label": "Foundation",
          "type": "choice",
          "choices": [
            {
              "id": "none",
              "label": "None",
              "price": 0
            },
            {
              "id": "box",
              "label": "Box spring, 9 in",
              "price": 189
            },
            {
              "id": "low",
              "label": "Low-profile foundation, 5 in",
              "price": 169
            },
            {
              "id": "adjustable",
              "label": "Adjustable power base",
              "price": 899
            }
          ]
        }
      ],
      "inStock": true,
      "warrantyYears": 10,
      "images": [],
      "arModel": {
        "on": true,
        "source": "auto",
        "mattress": {
          "topStyle": "euro",
          "topIn": 3.5
        },
        "tex": {
          "main": "assets/img/ar/knit-white.jpg",
          "top": "assets/img/ar/quilt-pillow.jpg"
        },
        "tileCm": 40
      }
    },
    {
      "id": "oakridge-platform",
      "type": "bed",
      "name": "Oakridge Solid Wood Platform",
      "tagline": "Clean lines in solid hardwood",
      "description": "The Oakridge Solid Wood Platform: clean lines in solid hardwood. Fits standard Canadian mattress sizes, ships flat-packed or fully assembled by our delivery team.",
      "category": "Platform",
      "firmness": null,
      "firmnessLabel": null,
      "firmnessGroup": null,
      "materials": [
        "Solid wood"
      ],
      "style": "Platform",
      "height": null,
      "features": [
        "Solid oak and birch construction",
        "No box spring needed",
        "Centre support legs",
        "Tool-light assembly"
      ],
      "specs": {
        "Style": "Platform",
        "Materials": "Solid wood",
        "Finishes": "Natural oak, Walnut, White",
        "Box spring": "Not required",
        "Weight capacity": "Up to 700 lb",
        "Warranty": "5 years"
      },
      "rating": 4.8,
      "reviewCount": 264,
      "badge": "Best seller",
      "colors": {
        "base": "#c9a26b",
        "accent": "#8a6a44",
        "trim": "#efe3cf"
      },
      "sizes": [
        "twin",
        "twin-xl",
        "double",
        "queen",
        "king",
        "cal-king"
      ],
      "prices": {
        "twin": 659,
        "twin-xl": 729,
        "double": 919,
        "queen": 1099,
        "king": 1359,
        "cal-king": 1409
      },
      "compareAt": {
        "twin": 759,
        "twin-xl": 839,
        "double": 1059,
        "queen": 1259,
        "king": 1559,
        "cal-king": 1619
      },
      "options": [
        {
          "id": "finish",
          "label": "Finish",
          "type": "swatch",
          "choices": [
            {
              "id": "natural-oak",
              "label": "Natural oak",
              "price": 0,
              "swatch": "#c9a26b"
            },
            {
              "id": "walnut",
              "label": "Walnut",
              "price": 0,
              "swatch": "#6b4a33"
            },
            {
              "id": "white",
              "label": "White",
              "price": 0,
              "swatch": "#f2f0eb"
            }
          ]
        },
        {
          "id": "headboard",
          "label": "Headboard",
          "type": "choice",
          "choices": [
            {
              "id": "standard",
              "label": "Standard",
              "price": 0
            },
            {
              "id": "tall",
              "label": "Tall panel",
              "price": 149
            },
            {
              "id": "none",
              "label": "No headboard",
              "price": -100
            }
          ]
        },
        {
          "id": "assembly",
          "label": "In-room assembly",
          "type": "toggle",
          "choices": [
            {
              "id": "no",
              "label": "I'll assemble it",
              "price": 0
            },
            {
              "id": "yes",
              "label": "Assemble for me",
              "price": 129
            }
          ]
        },
        {
          "id": "mattress-bundle",
          "label": "Bundle a mattress",
          "type": "choice",
          "choices": [
            {
              "id": "none",
              "label": "No mattress",
              "price": 0
            },
            {
              "id": "essential-foam",
              "label": "Essential Foam (save $100)",
              "price": 499
            },
            {
              "id": "cloud-nine-hybrid",
              "label": "Cloud Nine Hybrid (save $150)",
              "price": 1349
            }
          ]
        }
      ],
      "inStock": true,
      "warrantyYears": 5,
      "images": [],
      "arModel": {
        "on": true,
        "source": "auto",
        "frame": {
          "addW": 4,
          "addL": 3,
          "deck": 10,
          "rail": 5,
          "solid": false,
          "head": 40,
          "headT": 2,
          "foot": 0,
          "upper": 0
        },
        "tex": {
          "finishes": {
            "natural-oak": "assets/img/ar/oak.jpg",
            "walnut": "assets/img/ar/walnut.jpg",
            "white": "assets/img/ar/white-wood.jpg"
          }
        },
        "tileCm": 60
      }
    },
    {
      "id": "haven-upholstered",
      "type": "bed",
      "name": "Haven Upholstered Bed",
      "tagline": "Soft channel-tufted headboard",
      "description": "The Haven Upholstered Bed: soft channel-tufted headboard. Fits standard Canadian mattress sizes, ships flat-packed or fully assembled by our delivery team.",
      "category": "Upholstered",
      "firmness": null,
      "firmnessLabel": null,
      "firmnessGroup": null,
      "materials": [
        "Upholstered",
        "Solid wood"
      ],
      "style": "Upholstered",
      "height": null,
      "features": [
        "Performance fabric, easy to clean",
        "Channel-tufted 52 in headboard",
        "Slatted base, no box spring needed",
        "Hidden under-bed clearance of 6 in"
      ],
      "specs": {
        "Style": "Upholstered",
        "Materials": "Upholstered, Solid wood",
        "Finishes": "Oatmeal linen, Slate grey, Navy velvet, Sage velvet",
        "Box spring": "Not required",
        "Weight capacity": "Up to 700 lb",
        "Warranty": "5 years"
      },
      "rating": 4.7,
      "reviewCount": 188,
      "badge": "New",
      "colors": {
        "base": "#d9cdb8",
        "accent": "#a8987f",
        "trim": "#f1ebe0"
      },
      "sizes": [
        "twin",
        "twin-xl",
        "double",
        "queen",
        "king",
        "cal-king"
      ],
      "prices": {
        "twin": 779,
        "twin-xl": 859,
        "double": 1089,
        "queen": 1299,
        "king": 1609,
        "cal-king": 1659
      },
      "compareAt": {
        "twin": 929,
        "twin-xl": 1029,
        "double": 1309,
        "queen": 1559,
        "king": 1929,
        "cal-king": 1989
      },
      "options": [
        {
          "id": "finish",
          "label": "Finish",
          "type": "swatch",
          "choices": [
            {
              "id": "oatmeal-linen",
              "label": "Oatmeal linen",
              "price": 0,
              "swatch": "#d9cdb8"
            },
            {
              "id": "slate-grey",
              "label": "Slate grey",
              "price": 0,
              "swatch": "#6f7782"
            },
            {
              "id": "navy-velvet",
              "label": "Navy velvet",
              "price": 0,
              "swatch": "#26365e"
            },
            {
              "id": "sage-velvet",
              "label": "Sage velvet",
              "price": 0,
              "swatch": "#8fa89b"
            }
          ]
        },
        {
          "id": "headboard",
          "label": "Headboard",
          "type": "choice",
          "choices": [
            {
              "id": "standard",
              "label": "Standard",
              "price": 0
            },
            {
              "id": "tall",
              "label": "Tall panel",
              "price": 149
            },
            {
              "id": "none",
              "label": "No headboard",
              "price": -100
            }
          ]
        },
        {
          "id": "storage",
          "label": "Under-bed storage",
          "type": "choice",
          "choices": [
            {
              "id": "none",
              "label": "None",
              "price": 0
            },
            {
              "id": "drawers",
              "label": "2 side drawers",
              "price": 249
            },
            {
              "id": "lift",
              "label": "Gas-lift storage",
              "price": 399
            }
          ]
        },
        {
          "id": "assembly",
          "label": "In-room assembly",
          "type": "toggle",
          "choices": [
            {
              "id": "no",
              "label": "I'll assemble it",
              "price": 0
            },
            {
              "id": "yes",
              "label": "Assemble for me",
              "price": 129
            }
          ]
        },
        {
          "id": "mattress-bundle",
          "label": "Bundle a mattress",
          "type": "choice",
          "choices": [
            {
              "id": "none",
              "label": "No mattress",
              "price": 0
            },
            {
              "id": "essential-foam",
              "label": "Essential Foam (save $100)",
              "price": 499
            },
            {
              "id": "cloud-nine-hybrid",
              "label": "Cloud Nine Hybrid (save $150)",
              "price": 1349
            }
          ]
        }
      ],
      "inStock": true,
      "warrantyYears": 5,
      "images": [],
      "arModel": {
        "on": true,
        "source": "auto",
        "frame": {
          "addW": 6,
          "addL": 4,
          "deck": 12,
          "rail": 12,
          "solid": true,
          "head": 52,
          "headT": 5,
          "foot": 0,
          "upper": 0
        },
        "tex": {
          "finishes": {
            "oatmeal-linen": "assets/img/ar/oatmeal-linen.jpg",
            "slate-grey": "assets/img/ar/slate-grey-linen.jpg",
            "navy-velvet": "assets/img/ar/navy-velvet.jpg",
            "sage-velvet": "assets/img/ar/sage-velvet.jpg"
          }
        },
        "tileCm": 25
      }
    },
    {
      "id": "stowaway-storage",
      "type": "bed",
      "name": "Stowaway Storage Bed",
      "tagline": "Four deep drawers, zero clutter",
      "description": "The Stowaway Storage Bed: four deep drawers, zero clutter. Fits standard Canadian mattress sizes, ships flat-packed or fully assembled by our delivery team.",
      "category": "Storage",
      "firmness": null,
      "firmnessLabel": null,
      "firmnessGroup": null,
      "materials": [
        "Engineered wood",
        "Solid wood"
      ],
      "style": "Storage",
      "height": null,
      "features": [
        "4 full-extension drawers",
        "Soft-close runners",
        "Bookcase headboard option",
        "Built for small condos"
      ],
      "specs": {
        "Style": "Storage",
        "Materials": "Engineered wood, Solid wood",
        "Finishes": "White, Walnut, Charcoal",
        "Box spring": "Not required",
        "Weight capacity": "Up to 700 lb",
        "Warranty": "5 years"
      },
      "rating": 4.6,
      "reviewCount": 231,
      "badge": "Space saver",
      "colors": {
        "base": "#f2f0eb",
        "accent": "#b5ada0",
        "trim": "#e2ddd3"
      },
      "sizes": [
        "twin",
        "twin-xl",
        "double",
        "queen",
        "king",
        "cal-king"
      ],
      "prices": {
        "twin": 839,
        "twin-xl": 919,
        "double": 1179,
        "queen": 1399,
        "king": 1729,
        "cal-king": 1789
      },
      "compareAt": {
        "twin": 1009,
        "twin-xl": 1099,
        "double": 1409,
        "queen": 1679,
        "king": 2069,
        "cal-king": 2149
      },
      "options": [
        {
          "id": "finish",
          "label": "Finish",
          "type": "swatch",
          "choices": [
            {
              "id": "white",
              "label": "White",
              "price": 0,
              "swatch": "#f2f0eb"
            },
            {
              "id": "walnut",
              "label": "Walnut",
              "price": 0,
              "swatch": "#6b4a33"
            },
            {
              "id": "charcoal",
              "label": "Charcoal",
              "price": 0,
              "swatch": "#3a3d42"
            }
          ]
        },
        {
          "id": "headboard",
          "label": "Headboard",
          "type": "choice",
          "choices": [
            {
              "id": "standard",
              "label": "Standard",
              "price": 0
            },
            {
              "id": "tall",
              "label": "Tall panel",
              "price": 149
            },
            {
              "id": "none",
              "label": "No headboard",
              "price": -100
            }
          ]
        },
        {
          "id": "assembly",
          "label": "In-room assembly",
          "type": "toggle",
          "choices": [
            {
              "id": "no",
              "label": "I'll assemble it",
              "price": 0
            },
            {
              "id": "yes",
              "label": "Assemble for me",
              "price": 129
            }
          ]
        },
        {
          "id": "mattress-bundle",
          "label": "Bundle a mattress",
          "type": "choice",
          "choices": [
            {
              "id": "none",
              "label": "No mattress",
              "price": 0
            },
            {
              "id": "essential-foam",
              "label": "Essential Foam (save $100)",
              "price": 499
            },
            {
              "id": "cloud-nine-hybrid",
              "label": "Cloud Nine Hybrid (save $150)",
              "price": 1349
            }
          ]
        }
      ],
      "inStock": true,
      "warrantyYears": 5,
      "images": [],
      "arModel": {
        "on": true,
        "source": "auto",
        "frame": {
          "addW": 4,
          "addL": 3,
          "deck": 16,
          "rail": 16,
          "solid": true,
          "head": 46,
          "headT": 3,
          "foot": 0,
          "upper": 0
        },
        "tex": {
          "finishes": {
            "white": "assets/img/ar/white-wood.jpg",
            "walnut": "assets/img/ar/walnut.jpg",
            "charcoal": "assets/img/ar/charcoal-wood.jpg"
          }
        },
        "tileCm": 60
      }
    },
    {
      "id": "metro-metal",
      "type": "bed",
      "name": "Metro Metal Bed",
      "tagline": "Industrial frame that lasts",
      "description": "The Metro Metal Bed: industrial frame that lasts. Fits standard Canadian mattress sizes, ships flat-packed or fully assembled by our delivery team.",
      "category": "Metal",
      "firmness": null,
      "firmnessLabel": null,
      "firmnessGroup": null,
      "materials": [
        "Metal"
      ],
      "style": "Metal",
      "height": null,
      "features": [
        "Powder-coated steel",
        "14 in under-bed storage space",
        "Squeak-free joints",
        "Assembles in 20 minutes"
      ],
      "specs": {
        "Style": "Metal",
        "Materials": "Metal",
        "Finishes": "Matte black, Brushed brass, White",
        "Box spring": "Not required",
        "Weight capacity": "Up to 700 lb",
        "Warranty": "5 years"
      },
      "rating": 4.5,
      "reviewCount": 402,
      "badge": "Great value",
      "colors": {
        "base": "#2b2b2e",
        "accent": "#55575c",
        "trim": "#e8e6e1"
      },
      "sizes": [
        "twin",
        "twin-xl",
        "double",
        "queen",
        "king",
        "cal-king"
      ],
      "prices": {
        "twin": 329,
        "twin-xl": 359,
        "double": 459,
        "queen": 549,
        "king": 679,
        "cal-king": 699
      },
      "compareAt": {
        "twin": 389,
        "twin-xl": 429,
        "double": 549,
        "queen": 659,
        "king": 809,
        "cal-king": 839
      },
      "options": [
        {
          "id": "finish",
          "label": "Finish",
          "type": "swatch",
          "choices": [
            {
              "id": "matte-black",
              "label": "Matte black",
              "price": 0,
              "swatch": "#1f1f21"
            },
            {
              "id": "brushed-brass",
              "label": "Brushed brass",
              "price": 0,
              "swatch": "#b8965a"
            },
            {
              "id": "white",
              "label": "White",
              "price": 0,
              "swatch": "#f2f0eb"
            }
          ]
        },
        {
          "id": "assembly",
          "label": "In-room assembly",
          "type": "toggle",
          "choices": [
            {
              "id": "no",
              "label": "I'll assemble it",
              "price": 0
            },
            {
              "id": "yes",
              "label": "Assemble for me",
              "price": 129
            }
          ]
        },
        {
          "id": "mattress-bundle",
          "label": "Bundle a mattress",
          "type": "choice",
          "choices": [
            {
              "id": "none",
              "label": "No mattress",
              "price": 0
            },
            {
              "id": "essential-foam",
              "label": "Essential Foam (save $100)",
              "price": 499
            },
            {
              "id": "cloud-nine-hybrid",
              "label": "Cloud Nine Hybrid (save $150)",
              "price": 1349
            }
          ]
        }
      ],
      "inStock": true,
      "warrantyYears": 5,
      "images": [],
      "arModel": {
        "on": true,
        "source": "auto",
        "frame": {
          "addW": 2,
          "addL": 2,
          "deck": 14,
          "rail": 2,
          "solid": false,
          "head": 42,
          "headT": 1,
          "foot": 22,
          "upper": 0
        },
        "tex": {
          "finishes": {
            "matte-black": "assets/img/ar/matte-black-metal.jpg",
            "brushed-brass": "assets/img/ar/brushed-brass.jpg",
            "white": "assets/img/ar/white-metal.jpg"
          }
        },
        "tileCm": 40
      }
    },
    {
      "id": "glide-adjustable",
      "type": "bed",
      "name": "Glide Adjustable Base",
      "tagline": "Raise your head and feet at the touch of a button",
      "description": "The Glide Adjustable Base: raise your head and feet at the touch of a button. Fits standard Canadian mattress sizes, ships flat-packed or fully assembled by our delivery team.",
      "category": "Adjustable",
      "firmness": null,
      "firmnessLabel": null,
      "firmnessGroup": null,
      "materials": [
        "Metal",
        "Upholstered"
      ],
      "style": "Adjustable",
      "height": null,
      "features": [
        "Wireless remote with zero-gravity preset",
        "Head and foot articulation",
        "Under-bed lighting",
        "USB charging ports"
      ],
      "specs": {
        "Style": "Adjustable",
        "Materials": "Metal, Upholstered",
        "Finishes": "Charcoal, Oatmeal linen",
        "Box spring": "Works with foam and hybrid mattresses",
        "Weight capacity": "Up to 700 lb",
        "Warranty": "5 years"
      },
      "rating": 4.7,
      "reviewCount": 156,
      "badge": "Comfort tech",
      "colors": {
        "base": "#3a3d42",
        "accent": "#6f7782",
        "trim": "#d7d9dc"
      },
      "sizes": [
        "twin-xl",
        "double",
        "queen",
        "king",
        "cal-king"
      ],
      "prices": {
        "twin-xl": 989,
        "double": 1259,
        "queen": 1499,
        "king": 1859,
        "cal-king": 1919
      },
      "compareAt": {
        "twin-xl": 1239,
        "double": 1569,
        "queen": 1869,
        "king": 2319,
        "cal-king": 2399
      },
      "options": [
        {
          "id": "finish",
          "label": "Finish",
          "type": "swatch",
          "choices": [
            {
              "id": "charcoal",
              "label": "Charcoal",
              "price": 0,
              "swatch": "#3a3d42"
            },
            {
              "id": "oatmeal-linen",
              "label": "Oatmeal linen",
              "price": 0,
              "swatch": "#d9cdb8"
            }
          ]
        },
        {
          "id": "assembly",
          "label": "In-room assembly",
          "type": "toggle",
          "choices": [
            {
              "id": "no",
              "label": "I'll assemble it",
              "price": 0
            },
            {
              "id": "yes",
              "label": "Assemble for me",
              "price": 129
            }
          ]
        },
        {
          "id": "mattress-bundle",
          "label": "Bundle a mattress",
          "type": "choice",
          "choices": [
            {
              "id": "none",
              "label": "No mattress",
              "price": 0
            },
            {
              "id": "essential-foam",
              "label": "Essential Foam (save $100)",
              "price": 499
            },
            {
              "id": "cloud-nine-hybrid",
              "label": "Cloud Nine Hybrid (save $150)",
              "price": 1349
            }
          ]
        }
      ],
      "inStock": true,
      "warrantyYears": 5,
      "images": [],
      "arModel": {
        "on": true,
        "source": "auto",
        "frame": {
          "addW": 0,
          "addL": 0,
          "deck": 15,
          "rail": 7,
          "solid": false,
          "head": 0,
          "headT": 0,
          "foot": 0,
          "upper": 0
        },
        "tex": {
          "finishes": {
            "charcoal": "assets/img/ar/charcoal-fabric.jpg",
            "oatmeal-linen": "assets/img/ar/oatmeal-linen.jpg"
          }
        },
        "tileCm": 25
      }
    },
    {
      "id": "pine-bunk",
      "type": "bed",
      "name": "Pinecrest Bunk Bed",
      "tagline": "Twin over twin, built to climb on",
      "description": "The Pinecrest Bunk Bed: twin over twin, built to climb on. Fits standard Canadian mattress sizes, ships flat-packed or fully assembled by our delivery team. Double option is a twin over double.",
      "category": "Bunk & kids",
      "firmness": null,
      "firmnessLabel": null,
      "firmnessGroup": null,
      "materials": [
        "Solid wood"
      ],
      "style": "Bunk",
      "height": null,
      "features": [
        "Solid pine frame",
        "Full-length guard rails",
        "Splits into two beds",
        "Meets Canadian bunk bed safety rules"
      ],
      "specs": {
        "Style": "Bunk",
        "Materials": "Solid wood",
        "Finishes": "Natural oak, White",
        "Box spring": "Not required",
        "Weight capacity": "Up to 700 lb",
        "Warranty": "5 years"
      },
      "rating": 4.8,
      "reviewCount": 97,
      "badge": "For kids",
      "colors": {
        "base": "#e2c79b",
        "accent": "#a8875a",
        "trim": "#f3e7d3"
      },
      "sizes": [
        "twin",
        "double"
      ],
      "prices": {
        "twin": 599,
        "double": 839
      },
      "compareAt": {
        "twin": 689,
        "double": 959
      },
      "options": [
        {
          "id": "finish",
          "label": "Finish",
          "type": "swatch",
          "choices": [
            {
              "id": "natural-oak",
              "label": "Natural oak",
              "price": 0,
              "swatch": "#c9a26b"
            },
            {
              "id": "white",
              "label": "White",
              "price": 0,
              "swatch": "#f2f0eb"
            }
          ]
        },
        {
          "id": "assembly",
          "label": "In-room assembly",
          "type": "toggle",
          "choices": [
            {
              "id": "no",
              "label": "I'll assemble it",
              "price": 0
            },
            {
              "id": "yes",
              "label": "Assemble for me",
              "price": 129
            }
          ]
        },
        {
          "id": "mattress-bundle",
          "label": "Bundle a mattress",
          "type": "choice",
          "choices": [
            {
              "id": "none",
              "label": "No mattress",
              "price": 0
            },
            {
              "id": "essential-foam",
              "label": "Essential Foam (save $100)",
              "price": 499
            },
            {
              "id": "cloud-nine-hybrid",
              "label": "Cloud Nine Hybrid (save $150)",
              "price": 1349
            }
          ]
        }
      ],
      "inStock": true,
      "warrantyYears": 5,
      "images": [],
      "arModel": {
        "on": true,
        "source": "auto",
        "frame": {
          "addW": 3,
          "addL": 3,
          "deck": 8,
          "rail": 5,
          "solid": false,
          "head": 0,
          "headT": 0,
          "foot": 0,
          "upper": 58
        },
        "tex": {
          "finishes": {
            "natural-oak": "assets/img/ar/oak.jpg",
            "walnut": "assets/img/ar/walnut.jpg",
            "white": "assets/img/ar/white-wood.jpg"
          }
        },
        "tileCm": 60
      }
    },
    {
      "id": "nordic-low",
      "type": "bed",
      "name": "Nordic Low Profile Bed",
      "tagline": "Scandinavian floor-level platform",
      "description": "The Nordic Low Profile Bed: scandinavian floor-level platform. Fits standard Canadian mattress sizes, ships flat-packed or fully assembled by our delivery team.",
      "category": "Platform",
      "firmness": null,
      "firmnessLabel": null,
      "firmnessGroup": null,
      "materials": [
        "Solid wood"
      ],
      "style": "Platform",
      "height": null,
      "features": [
        "Low 8 in profile",
        "Rounded corners",
        "Solid birch slats",
        "Minimal look for modern rooms"
      ],
      "specs": {
        "Style": "Platform",
        "Materials": "Solid wood",
        "Finishes": "Natural oak, White, Walnut",
        "Box spring": "Not required",
        "Weight capacity": "Up to 700 lb",
        "Warranty": "5 years"
      },
      "rating": 4.6,
      "reviewCount": 143,
      "badge": null,
      "colors": {
        "base": "#d8b98c",
        "accent": "#a0825c",
        "trim": "#f2e8d8"
      },
      "sizes": [
        "twin",
        "twin-xl",
        "double",
        "queen",
        "king",
        "cal-king"
      ],
      "prices": {
        "twin": 539,
        "twin-xl": 589,
        "double": 759,
        "queen": 899,
        "king": 1109,
        "cal-king": 1149
      },
      "compareAt": {
        "twin": 619,
        "twin-xl": 679,
        "double": 869,
        "queen": 1029,
        "king": 1279,
        "cal-king": 1319
      },
      "options": [
        {
          "id": "finish",
          "label": "Finish",
          "type": "swatch",
          "choices": [
            {
              "id": "natural-oak",
              "label": "Natural oak",
              "price": 0,
              "swatch": "#c9a26b"
            },
            {
              "id": "white",
              "label": "White",
              "price": 0,
              "swatch": "#f2f0eb"
            },
            {
              "id": "walnut",
              "label": "Walnut",
              "price": 0,
              "swatch": "#6b4a33"
            }
          ]
        },
        {
          "id": "headboard",
          "label": "Headboard",
          "type": "choice",
          "choices": [
            {
              "id": "standard",
              "label": "Standard",
              "price": 0
            },
            {
              "id": "tall",
              "label": "Tall panel",
              "price": 149
            },
            {
              "id": "none",
              "label": "No headboard",
              "price": -100
            }
          ]
        },
        {
          "id": "assembly",
          "label": "In-room assembly",
          "type": "toggle",
          "choices": [
            {
              "id": "no",
              "label": "I'll assemble it",
              "price": 0
            },
            {
              "id": "yes",
              "label": "Assemble for me",
              "price": 129
            }
          ]
        },
        {
          "id": "mattress-bundle",
          "label": "Bundle a mattress",
          "type": "choice",
          "choices": [
            {
              "id": "none",
              "label": "No mattress",
              "price": 0
            },
            {
              "id": "essential-foam",
              "label": "Essential Foam (save $100)",
              "price": 499
            },
            {
              "id": "cloud-nine-hybrid",
              "label": "Cloud Nine Hybrid (save $150)",
              "price": 1349
            }
          ]
        }
      ],
      "inStock": true,
      "warrantyYears": 5,
      "images": [],
      "arModel": {
        "on": true,
        "source": "auto",
        "frame": {
          "addW": 4,
          "addL": 2,
          "deck": 7,
          "rail": 4,
          "solid": false,
          "head": 30,
          "headT": 1.5,
          "foot": 0,
          "upper": 0
        },
        "tex": {
          "finishes": {
            "natural-oak": "assets/img/ar/oak.jpg",
            "walnut": "assets/img/ar/walnut.jpg",
            "white": "assets/img/ar/white-wood.jpg"
          }
        },
        "tileCm": 60
      }
    },
    {
      "id": "regent-wingback",
      "type": "bed",
      "name": "Regent Wingback Bed",
      "tagline": "Statement wingback headboard",
      "description": "The Regent Wingback Bed: statement wingback headboard. Fits standard Canadian mattress sizes, ships flat-packed or fully assembled by our delivery team.",
      "category": "Upholstered",
      "firmness": null,
      "firmnessLabel": null,
      "firmnessGroup": null,
      "materials": [
        "Upholstered",
        "Solid wood"
      ],
      "style": "Upholstered",
      "height": null,
      "features": [
        "58 in wingback headboard",
        "Nailhead trim",
        "Velvet or linen upholstery",
        "Reinforced centre rail"
      ],
      "specs": {
        "Style": "Upholstered",
        "Materials": "Upholstered, Solid wood",
        "Finishes": "Navy velvet, Sage velvet, Slate grey, Oatmeal linen",
        "Box spring": "Not required",
        "Weight capacity": "Up to 700 lb",
        "Warranty": "5 years"
      },
      "rating": 4.9,
      "reviewCount": 88,
      "badge": "Luxury",
      "colors": {
        "base": "#26365e",
        "accent": "#1a2747",
        "trim": "#c9cfde"
      },
      "sizes": [
        "twin",
        "twin-xl",
        "double",
        "queen",
        "king",
        "cal-king"
      ],
      "prices": {
        "twin": 1019,
        "twin-xl": 1119,
        "double": 1429,
        "queen": 1699,
        "king": 2109,
        "cal-king": 2169
      },
      "compareAt": {
        "twin": 1219,
        "twin-xl": 1339,
        "double": 1709,
        "queen": 2039,
        "king": 2529,
        "cal-king": 2599
      },
      "options": [
        {
          "id": "finish",
          "label": "Finish",
          "type": "swatch",
          "choices": [
            {
              "id": "navy-velvet",
              "label": "Navy velvet",
              "price": 0,
              "swatch": "#26365e"
            },
            {
              "id": "sage-velvet",
              "label": "Sage velvet",
              "price": 0,
              "swatch": "#8fa89b"
            },
            {
              "id": "slate-grey",
              "label": "Slate grey",
              "price": 0,
              "swatch": "#6f7782"
            },
            {
              "id": "oatmeal-linen",
              "label": "Oatmeal linen",
              "price": 0,
              "swatch": "#d9cdb8"
            }
          ]
        },
        {
          "id": "storage",
          "label": "Under-bed storage",
          "type": "choice",
          "choices": [
            {
              "id": "none",
              "label": "None",
              "price": 0
            },
            {
              "id": "drawers",
              "label": "2 side drawers",
              "price": 249
            },
            {
              "id": "lift",
              "label": "Gas-lift storage",
              "price": 399
            }
          ]
        },
        {
          "id": "assembly",
          "label": "In-room assembly",
          "type": "toggle",
          "choices": [
            {
              "id": "no",
              "label": "I'll assemble it",
              "price": 0
            },
            {
              "id": "yes",
              "label": "Assemble for me",
              "price": 129
            }
          ]
        },
        {
          "id": "mattress-bundle",
          "label": "Bundle a mattress",
          "type": "choice",
          "choices": [
            {
              "id": "none",
              "label": "No mattress",
              "price": 0
            },
            {
              "id": "essential-foam",
              "label": "Essential Foam (save $100)",
              "price": 499
            },
            {
              "id": "cloud-nine-hybrid",
              "label": "Cloud Nine Hybrid (save $150)",
              "price": 1349
            }
          ]
        }
      ],
      "inStock": false,
      "warrantyYears": 5,
      "images": [],
      "arModel": {
        "on": true,
        "source": "auto",
        "frame": {
          "addW": 8,
          "addL": 5,
          "deck": 13,
          "rail": 13,
          "solid": true,
          "head": 58,
          "headT": 6,
          "foot": 0,
          "upper": 0
        },
        "tex": {
          "finishes": {
            "navy-velvet": "assets/img/ar/navy-velvet.jpg",
            "sage-velvet": "assets/img/ar/sage-velvet.jpg",
            "slate-grey": "assets/img/ar/slate-grey-linen.jpg",
            "oatmeal-linen": "assets/img/ar/oatmeal-linen.jpg"
          }
        },
        "tileCm": 25
      }
    }
  ]
};
