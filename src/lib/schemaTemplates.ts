export interface TemplateOutputConfig {
  /** Auto-enable local QR detection toggle */
  useLocalQRDetection: boolean;
  /** Auto-enable vision mode toggle */
  useVisionMode: boolean;
  /** Optional system prompt override for this document type */
  systemPrompt?: string;
  /** Ordered top-level CSV column keys. Empty array = auto-derive from schema properties */
  csvColumns: string[];
  /** Separator used when joining array values into a single CSV cell */
  csvArraySeparator: string;
}

export interface SchemaTemplate {
  id: string;
  name: string;
  category: string;
  description: string;
  schema: object;
  tags: string[];
  outputConfig: TemplateOutputConfig;
}

export const SCHEMA_TEMPLATES: SchemaTemplate[] = [
  {
    id: "rera-project-details",
    name: "RERA Project Details",
    category: "real-estate",
    description: "Extract project registration details, promoter information, and approval status from RERA documents",
    schema: {
      type: "object",
      properties: {
        rera_number: { type: "string", description: "RERA registration number" },
        project_name: { type: "string", description: "Name of the project" },
        project_type: { type: "string", description: "Type: residential, commercial, mixed" },
        promoter_details: {
          type: "object",
          properties: {
            name: { type: "string" },
            company_name: { type: "string" },
            address: { type: "string" },
            contact_number: { anyOf: [{ type: "string" }, { type: "null" }] },
            email: { anyOf: [{ type: "string" }, { type: "null" }] }
          },
          required: ["name", "company_name", "address"],
          additionalProperties: false
        },
        project_address: {
          type: "object",
          properties: {
            locality: { type: "string" },
            city: { type: "string" },
            district: { type: "string" },
            state: { type: "string" },
            pincode: { anyOf: [{ type: "string" }, { type: "null" }] }
          },
          required: ["locality", "city", "state"],
          additionalProperties: false
        },
        land_details: {
          type: "object",
          properties: {
            total_land_area: { anyOf: [{ type: "string" }, { type: "null" }] },
            carpet_area: { anyOf: [{ type: "string" }, { type: "null" }] },
            built_up_area: { anyOf: [{ type: "string" }, { type: "null" }] }
          },
          required: [],
          additionalProperties: false
        },
        approval_details: {
          type: "object",
          properties: {
            registration_date: { anyOf: [{ type: "string" }, { type: "null" }] },
            validity_date: { anyOf: [{ type: "string" }, { type: "null" }] },
            commencement_certificate_date: { anyOf: [{ type: "string" }, { type: "null" }] }
          },
          required: [],
          additionalProperties: false
        },
        total_units: { anyOf: [{ type: "number" }, { type: "null" }] },
        total_towers: { anyOf: [{ type: "number" }, { type: "null" }] },
        amenities: {
          type: "array",
          items: { type: "string" }
        },
        expected_completion_date: { anyOf: [{ type: "string" }, { type: "null" }] }
      },
      required: ["rera_number", "project_name", "promoter_details", "project_address"],
      additionalProperties: false
    },
    tags: ["rera", "registration", "project", "promoter", "approval"],
    outputConfig: {
      useLocalQRDetection: true,
      useVisionMode: false,
      csvColumns: ["rera_number", "project_name", "project_type", "promoter_details", "project_address", "land_details", "approval_details", "total_units", "total_towers", "amenities", "expected_completion_date"],
      csvArraySeparator: ", ",
    },
  },
  {
    id: "location-map",
    name: "Location Map & Landmarks",
    category: "real-estate",
    description: "Extract location map with GPS coordinates, nearby landmarks, distances, and connectivity details from brochures",
    schema: {
      type: "object",
      properties: {
        project_name: { type: "string" },
        project_address: { type: "string" },
        gps_coordinates: {
          type: "object",
          properties: {
            latitude: { anyOf: [{ type: "number" }, { type: "null" }] },
            longitude: { anyOf: [{ type: "number" }, { type: "null" }] }
          },
          required: [],
          additionalProperties: false
        },
        nearby_landmarks: {
          type: "array",
          items: {
            type: "object",
            properties: {
              landmark_name: { type: "string" },
              landmark_type: { type: "string", description: "school, hospital, metro, mall, airport, railway, bus_stand, etc." },
              distance: { anyOf: [{ type: "string" }, { type: "null" }], description: "Distance with unit (e.g., 2 km, 500 m)" },
              travel_time: { anyOf: [{ type: "string" }, { type: "null" }], description: "Approx travel time (e.g., 10 mins)" }
            },
            required: ["landmark_name", "landmark_type"],
            additionalProperties: false
          }
        },
        connectivity: {
          type: "object",
          properties: {
            nearest_metro: { anyOf: [{ type: "string" }, { type: "null" }] },
            nearest_railway: { anyOf: [{ type: "string" }, { type: "null" }] },
            nearest_airport: { anyOf: [{ type: "string" }, { type: "null" }] },
            major_roads: {
              type: "array",
              items: { type: "string" }
            },
            highways: {
              type: "array",
              items: { type: "string" }
            }
          },
          required: [],
          additionalProperties: false
        },
        schools_nearby: {
          type: "array",
          items: {
            type: "object",
            properties: {
              name: { type: "string" },
              distance: { anyOf: [{ type: "string" }, { type: "null" }] }
            },
            required: ["name"],
            additionalProperties: false
          }
        },
        hospitals_nearby: {
          type: "array",
          items: {
            type: "object",
            properties: {
              name: { type: "string" },
              distance: { anyOf: [{ type: "string" }, { type: "null" }] }
            },
            required: ["name"],
            additionalProperties: false
          }
        },
        shopping_nearby: {
          type: "array",
          items: {
            type: "object",
            properties: {
              name: { type: "string" },
              distance: { anyOf: [{ type: "string" }, { type: "null" }] }
            },
            required: ["name"],
            additionalProperties: false
          }
        },
        location_map_image: {
          type: "object",
          properties: {
            description: { type: "string", description: "Description of the location map" },
            page_number: { type: "number" },
            bounding_box: {
              type: "object",
              properties: {
                x: { type: "number", description: "X coordinate (normalized 0-1)" },
                y: { type: "number", description: "Y coordinate (normalized 0-1)" },
                width: { type: "number", description: "Width (normalized 0-1)" },
                height: { type: "number", description: "Height (normalized 0-1)" }
              },
              required: ["x", "y", "width", "height"],
              additionalProperties: false
            }
          },
          required: ["description"],
          additionalProperties: false
        }
      },
      required: ["project_name", "project_address", "nearby_landmarks"],
      additionalProperties: false
    },
    tags: ["location", "map", "coordinates", "landmarks", "connectivity", "distance", "image"],
    outputConfig: {
      useLocalQRDetection: false,
      useVisionMode: false,
      csvColumns: ["project_name", "project_address", "gps_coordinates", "nearby_landmarks", "connectivity", "schools_nearby", "hospitals_nearby", "shopping_nearby", "location_map_image"],
      csvArraySeparator: " | ",
    },
  },
  {
    id: "sale-agreement",
    name: "Sale Agreement",
    category: "real-estate",
    description: "Extract key details from property sale/purchase agreements",
    schema: {
      type: "object",
      properties: {
        agreement_date: { type: "string" },
        agreement_type: { type: "string", description: "Sale deed, agreement to sell, etc." },
        seller_details: {
          type: "array",
          items: {
            type: "object",
            properties: {
              name: { type: "string" },
              address: { type: "string" },
              pan_number: { anyOf: [{ type: "string" }, { type: "null" }] }
            },
            required: ["name", "address"],
            additionalProperties: false
          }
        },
        buyer_details: {
          type: "array",
          items: {
            type: "object",
            properties: {
              name: { type: "string" },
              address: { type: "string" },
              pan_number: { anyOf: [{ type: "string" }, { type: "null" }] },
              share_percentage: { anyOf: [{ type: "number" }, { type: "null" }] }
            },
            required: ["name", "address"],
            additionalProperties: false
          }
        },
        property_details: {
          type: "object",
          properties: {
            property_type: { type: "string" },
            unit_number: { type: "string" },
            floor_number: { anyOf: [{ type: "string" }, { type: "null" }] },
            project_name: { type: "string" },
            carpet_area: { type: "string" },
            address: { type: "string" }
          },
          required: ["property_type", "unit_number", "project_name", "address"],
          additionalProperties: false
        },
        consideration: {
          type: "object",
          properties: {
            total_sale_value: { type: "number" },
            earnest_money: { anyOf: [{ type: "number" }, { type: "null" }] },
            amount_paid: { anyOf: [{ type: "number" }, { type: "null" }] },
            balance_amount: { anyOf: [{ type: "number" }, { type: "null" }] }
          },
          required: ["total_sale_value"],
          additionalProperties: false
        },
        possession_date: { anyOf: [{ type: "string" }, { type: "null" }] },
        registration_details: {
          type: "object",
          properties: {
            registration_number: { anyOf: [{ type: "string" }, { type: "null" }] },
            registration_date: { anyOf: [{ type: "string" }, { type: "null" }] },
            sub_registrar_office: { anyOf: [{ type: "string" }, { type: "null" }] }
          },
          required: [],
          additionalProperties: false
        }
      },
      required: ["agreement_date", "seller_details", "buyer_details", "property_details", "consideration"],
      additionalProperties: false
    },
    tags: ["sale", "agreement", "deed", "buyer", "seller", "registration"],
    outputConfig: {
      useLocalQRDetection: true,
      useVisionMode: false,
      csvColumns: ["agreement_date", "agreement_type", "seller_details", "buyer_details", "property_details", "consideration", "possession_date", "registration_details"],
      csvArraySeparator: " | ",
    },
  },
  {
    id: "allotment-letter",
    name: "Allotment Letter",
    category: "real-estate",
    description: "Extract details from property allotment letters issued by developers",
    schema: {
      type: "object",
      properties: {
        allotment_date: { type: "string" },
        allotment_number: { type: "string" },
        developer_details: {
          type: "object",
          properties: {
            company_name: { type: "string" },
            rera_number: { anyOf: [{ type: "string" }, { type: "null" }] },
            address: { anyOf: [{ type: "string" }, { type: "null" }] }
          },
          required: ["company_name"],
          additionalProperties: false
        },
        allottee_details: {
          type: "array",
          items: {
            type: "object",
            properties: {
              name: { type: "string" },
              relationship: { type: "string", description: "Primary applicant, co-applicant, etc." },
              address: { type: "string" },
              contact_number: { anyOf: [{ type: "string" }, { type: "null" }] },
              email: { anyOf: [{ type: "string" }, { type: "null" }] }
            },
            required: ["name", "address"],
            additionalProperties: false
          }
        },
        project_name: { type: "string" },
        unit_details: {
          type: "object",
          properties: {
            unit_number: { type: "string" },
            tower_wing: { anyOf: [{ type: "string" }, { type: "null" }] },
            floor: { type: "string" },
            unit_type: { type: "string" },
            carpet_area: { type: "string" }
          },
          required: ["unit_number", "floor", "unit_type", "carpet_area"],
          additionalProperties: false
        },
        financial_details: {
          type: "object",
          properties: {
            total_consideration: { type: "number" },
            booking_amount_paid: { type: "number" },
            balance_payable: { type: "number" }
          },
          required: ["total_consideration", "booking_amount_paid"],
          additionalProperties: false
        },
        expected_possession_date: { anyOf: [{ type: "string" }, { type: "null" }] }
      },
      required: ["allotment_date", "allotment_number", "developer_details", "allottee_details", "project_name", "unit_details", "financial_details"],
      additionalProperties: false
    },
    tags: ["allotment", "booking", "developer", "unit", "possession"],
    outputConfig: {
      useLocalQRDetection: true,
      useVisionMode: false,
      csvColumns: ["allotment_date", "allotment_number", "developer_details", "allottee_details", "project_name", "unit_details", "financial_details", "expected_possession_date"],
      csvArraySeparator: " | ",
    },
  },
  {
    id: "floor-plan-extraction",
    name: "Floor Plan & Layout",
    category: "real-estate",
    description: "Extract floor plan details and room dimensions from layout drawings",
    schema: {
      type: "object",
      properties: {
        project_name: { type: "string" },
        unit_type: { type: "string", description: "1BHK, 2BHK, 3BHK, etc." },
        total_carpet_area: { type: "string" },
        rooms: {
          type: "array",
          items: {
            type: "object",
            properties: {
              room_name: { type: "string", description: "Living room, bedroom, kitchen, etc." },
              dimensions: { anyOf: [{ type: "string" }, { type: "null" }] },
              area: { anyOf: [{ type: "string" }, { type: "null" }] }
            },
            required: ["room_name"],
            additionalProperties: false
          }
        },
        balconies: {
          type: "array",
          items: {
            type: "object",
            properties: {
              name: { type: "string" },
              area: { anyOf: [{ type: "string" }, { type: "null" }] }
            },
            required: ["name"],
            additionalProperties: false
          }
        },
        bathrooms_count: { type: "number" },
        bedrooms_count: { type: "number" },
        facing: { anyOf: [{ type: "string" }, { type: "null" }] },
        floor_plan_image: {
          type: "object",
          properties: {
            description: { type: "string" },
            page_number: { type: "number" },
            bounding_box: {
              type: "object",
              properties: {
                x: { type: "number" },
                y: { type: "number" },
                width: { type: "number" },
                height: { type: "number" }
              },
              required: ["x", "y", "width", "height"],
              additionalProperties: false
            }
          },
          required: ["description"],
          additionalProperties: false
        }
      },
      required: ["project_name", "unit_type", "rooms"],
      additionalProperties: false
    },
    tags: ["floor-plan", "layout", "dimensions", "rooms", "image"],
    outputConfig: {
      useLocalQRDetection: false,
      useVisionMode: false,
      csvColumns: ["project_name", "unit_type", "total_carpet_area", "bedrooms_count", "bathrooms_count", "facing", "rooms", "balconies", "floor_plan_image"],
      csvArraySeparator: " | ",
    },
  },
  {
    id: "occupancy-certificate",
    name: "Occupancy Certificate",
    category: "real-estate",
    description: "Extract compliance status details from Occupancy Certificate (OC), Completion Certificate (CC), or Registry Started documents",
    schema: {
      $schema: "http://json-schema.org/draft-07/schema#",
      type: "object",
      properties: {
        complianceStatus: {
          title: "Compliance Status",
          description: "Compliance status of the project such as Completion Certificate (CC), Occupancy Certificate (OC), or Registry Started.",
          type: "string",
          enum: [
            "Completion Certificate (CC)",
            "Occupancy Certificate (OC)",
            "Registry Started",
            "Others"
          ]
        },
        reraId: {
          title: "RERA ID",
          description: "The unique RERA registration ID for the project.",
          type: "string"
        },
        towerName: {
          title: "Tower Name",
          description: "The name or identifier of the tower related to this compliance document.",
          type: "string"
        },
        documentType: {
          title: "Document Type",
          description: "Definition: This field classifies the official document based on its primary legal purpose and scope, determined by a strict analysis of its operative clauses. The classification is not based on superficial keywords but on the confirmed final intent of the document. Allowed Values and Detailed Logic: 1. \"Full Occupancy Certificate\" * Definition: A final and unconditional grant of permission for inhabitants to legally occupy the entirety of a building, project, or defined phase as described in the document's scope. * Identification Logic: To be assigned this value, the document must contain a definitive operative granting clause for occupancy (e.g., \"I hereby grant permission for the occupation...\"). Furthermore, the scope of the approval must cover all components of the project (all towers, all floors, etc.) and must not be explicitly labeled as \"Partial.\" 2. \"Part Occupancy Certificate\" * Definition: A grant of permission for inhabitants to legally occupy a specific, completed portion of a larger project where other parts are still under construction or not yet approved. * Identification Logic: The document must contain a definitive operative granting clause for occupancy. It will be classified as \"Part\" if it is explicitly titled \"Partial Occupancy Certificate\" or if the body of the text clearly limits the approval to a significant but incomplete portion of the overall project. 3. \"Tower Occupancy Certificate\" * Definition: A specific sub-type of a \"Part Occupancy Certificate\" that grants occupation permission for one or more explicitly named towers, blocks, or floors within a larger project. * Identification Logic: The document must contain a definitive operative granting clause for occupancy. The key differentiator is that the subject line or the body of the approval will precisely name the components being approved (e.g., \"Grant of Part occupation certificate for Tower-B-3...\"). 4. \"Full Completion Certificate\" * Definition: An official certification that the construction of the entire project or phase has been completed according to the sanctioned plans. This is not a permit for occupation. * Identification Logic: The document's operative clause must certify the completion of construction (e.g., \"it is hereby certified that the required development works ... have been completed\"). The title will explicitly be \"Completion Certificate,\" and the scope must cover the entire project. 5. \"Ongoing Certificate\" * Definition: A catch-all category for any document related to the approval process that is not a final grant of permission. This includes applications, official requests, status updates, or certificates for partial completion of construction work. * Identification Logic: This value is assigned if the document lacks a definitive operative granting clause. If the document's intent is to apply for, request, or provide a status report on a certificate, it falls into this category.",
          type: "string"
        },
        date: {
          title: "Date",
          description: "Definition: This field captures the single, official Issuance Date of the document. This date represents the moment the certificate was legally issued, signed, and finalized by the governing authority, making it the effective date of the document. Extraction Rules and Verification Process: 1. Primary Goal: The objective is to identify the single, authoritative Issuance Date and distinguish it from all other dates mentioned in the document. 2. Authoritative Source of the Date: The correct date is the one that signifies the finalization of the document itself. It is almost always located in one of these positions: * At the top of the document, adjacent to the primary Memo No., File No., or reference number (e.g., Memo No. ZP-1054/.../2020/6382 Dated: 09-03-2020). * Within the final signature block, indicating the date of signing. 3. Critical Rejection Criteria (Dates to Ignore): To ensure accuracy, the following types of dates are explicitly identified and rejected: * Application Dates: Dates mentioned in the subject line or body that refer to when the developer applied for the certificate (e.g., \"...refer to your application dated 19.09.2023...\"). * Reference Dates: Dates belonging to other documents mentioned or referenced in the text (e.g., Fire NOC dates, environmental clearance dates, dates of previous memos). * Inspection Dates: Dates on which a site inspection was conducted. 4. Format: * The final, verified date is always formatted as DD-MM-YYYY. * If a valid Issuance Date cannot be identified after applying all the rules above, the literal string \"Not Found\" is used.",
          type: "string"
        }
      },
      required: ["complianceStatus", "documentType", "date"]
    },
    tags: ["oc", "cc", "occupancy", "completion", "certificate", "compliance", "registry", "tower", "rera"],
    outputConfig: {
      useLocalQRDetection: true,
      useVisionMode: false,
      csvColumns: ["reraId", "towerName", "complianceStatus", "documentType", "date"],
      csvArraySeparator: ", ",
    },
  },
  {
    id: "encumbrance-certificate",
    name: "Encumbrance Certificate",
    category: "real-estate",
    description: "Extract encumbrance details and property transaction history",
    schema: {
      type: "object",
      properties: {
        ec_number: { type: "string" },
        issue_date: { type: "string" },
        period_from: { type: "string" },
        period_to: { type: "string" },
        issuing_office: { type: "string" },
        property_details: {
          type: "object",
          properties: {
            survey_number: { type: "string" },
            property_address: { type: "string" },
            extent: { anyOf: [{ type: "string" }, { type: "null" }] }
          },
          required: ["survey_number", "property_address"],
          additionalProperties: false
        },
        transactions: {
          type: "array",
          items: {
            type: "object",
            properties: {
              document_number: { type: "string" },
              document_date: { type: "string" },
              document_type: { type: "string", description: "Sale deed, mortgage, release, etc." },
              executant: { type: "string" },
              claimant: { type: "string" }
            },
            required: ["document_number", "document_date", "document_type", "executant", "claimant"],
            additionalProperties: false
          }
        },
        encumbrance_status: { type: "string", description: "nil encumbrance or encumbered" }
      },
      required: ["ec_number", "issue_date", "period_from", "period_to", "property_details", "encumbrance_status"],
      additionalProperties: false
    },
    tags: ["ec", "encumbrance", "title", "mortgage", "transactions"],
    outputConfig: {
      useLocalQRDetection: false,
      useVisionMode: false,
      csvColumns: ["ec_number", "issue_date", "period_from", "period_to", "issuing_office", "property_details", "encumbrance_status", "transactions"],
      csvArraySeparator: " | ",
    },
  },
  {
    id: "project-photos",
    name: "Project Photos Extraction",
    category: "real-estate",
    description: "Extract and categorize images from project documents (PDF, JPG, PNG). Detects collages, segments individual images, and provides bounding boxes for cropping into a zip file.",
    schema: {
      type: "object",
      properties: {
        document_name: {
          type: "string",
          description: "Source file name or identifier (e.g., PRTR01200001 - 2015-03-12.pdf)"
        },
        file_type: {
          type: "string",
          enum: ["pdf", "jpg", "png"],
          description: "Detected file type of the input document"
        },
        total_pages: {
          anyOf: [{ type: "number" }, { type: "null" }],
          description: "Total pages in the document (null for single images)"
        },
        is_collage: {
          type: "boolean",
          description: "Whether the image/page contains multiple distinct images arranged as a collage"
        },
        extracted_images: {
          type: "array",
          items: {
            type: "object",
            properties: {
              image_id: {
                type: "string",
                description: "Unique identifier for extracted image (e.g., IMG_001)"
              },
              page_number: {
                anyOf: [{ type: "number" }, { type: "null" }],
                description: "Page number in PDF (1-indexed), null for standalone images"
              },
              content_category: {
                type: "string",
                enum: [
                  "Typical_Plan",
                  "Acupressure_Park",
                  "Aerobics_Centre",
                  "Air_Hockey",
                  "Air_Purification_Systems",
                  "Amphitheatre",
                  "Archery_Range",
                  "Art_and_Craft_Studio",
                  "Art_Gallery",
                  "ATM",
                  "Automated_Car_Wash",
                  "Ayurvedic_Centre",
                  "Badminton_Court",
                  "Banquet_Hall",
                  "Bar_Chill_Out_Lounge",
                  "Barbecue",
                  "Basketball_Court",
                  "Beach_Volley_Ball_Court",
                  "Billiards",
                  "Boom_Barrier",
                  "Borewell_Water_Supply",
                  "Bowling_Alley",
                  "Braille_Signage",
                  "Bus_Shelter",
                  "Business_Lounge",
                  "Cabana_Sitting",
                  "Cafeteria",
                  "Car_Wash_Area",
                  "Card_Room",
                  "Carrom",
                  "CCTV_Camera_Security",
                  "Centralized_Air_Conditioning",
                  "Changing_Area",
                  "Chess",
                  "Childrens_Play_Area",
                  "Cigar_Lounge",
                  "Clinic",
                  "Club_House",
                  "Community_Garden_Urban_Farming",
                  "Community_Hall",
                  "Conference_Room",
                  "Co_Working_Spaces",
                  "Creche_Day_Care",
                  "Cricket_Pitch",
                  "Cycling_Track",
                  "Dance_Studio",
                  "Dart_Board",
                  "Defibrillators_in_Common_Areas",
                  "Emergency_Exits",
                  "Escalators",
                  "EV_Charging_Stations",
                  "Exterior_Landscape",
                  "Flower_Garden",
                  "Food_Court",
                  "Foosball",
                  "Football",
                  "Forest_Trail",
                  "Fountain",
                  "Futsal",
                  "Gaming_Zones",
                  "Garbage_Disposal",
                  "Gazebo",
                  "Golf_Course",
                  "Golf_Putty",
                  "Golf_Simulator",
                  "Grocery_Shop",
                  "Gymnasium",
                  "Heli_Pad",
                  "Indoor_Games",
                  "Infinity_Pool",
                  "Internal_Road",
                  "Internal_Street_Lights",
                  "Jacuzzi",
                  "Jogging_Track",
                  "Landscape_Garden",
                  "Lawn_Tennis_Court",
                  "Letter_Box",
                  "Library",
                  "Lifts",
                  "Lounge",
                  "Manicured_Garden",
                  "Massage_Room",
                  "Medical_Centre",
                  "Milk_Booth",
                  "Mini_Theatre",
                  "Multipurpose_Court",
                  "Multipurpose_Hall",
                  "Music_Room",
                  "Natural_Pond",
                  "Nature_Trail",
                  "Open_Space",
                  "Outdoor_Event_Spaces",
                  "Park",
                  "Parking",
                  "Party_Lawn",
                  "Paved_Compound",
                  "Pedestrian_Friendly_Zones",
                  "Pergola",
                  "Permeable_Pavement",
                  "Pet_Park",
                  "Petrol_Pump",
                  "Pilates_Studios",
                  "Piped_Gas",
                  "Pool_Table",
                  "Power_Substation",
                  "Private_Gardens_Balconies",
                  "Reading_Lounge",
                  "Recycling_Facilities",
                  "Reflexology_Park",
                  "Restaurant",
                  "Rock_Climbing_Wall",
                  "Rooftop_Lounge",
                  "Salon",
                  "Sand_Pit",
                  "Sauna",
                  "School",
                  "Security_Cabin",
                  "Senior_Citizen_Sitout",
                  "Shopping_Centre",
                  "Signage_and_Road_Markings",
                  "Sit_Out_Area",
                  "Skating_Rink",
                  "Society_Office",
                  "Solar_Panel",
                  "Spa",
                  "Squash_Court",
                  "Steam_Room",
                  "Sun_Deck",
                  "Swimming_Pool",
                  "Table_Tennis",
                  "Temple",
                  "Terrace_Garden",
                  "Theater_Home",
                  "Theatre",
                  "Theme_Park",
                  "Toddler_Pool",
                  "Toilet_for_Drivers",
                  "Tot_Lot",
                  "Video_Gaming_Room",
                  "Visitors_Parking",
                  "Volley_Ball_Court",
                  "Water_Park_Slides",
                  "Wine_Cellar",
                  "Yoga_Meditation_Area",
                  "Balcony",
                  "Bedroom",
                  "Dining_Room",
                  "Flat_Entrance",
                  "Intercom",
                  "Kids_Room",
                  "Kitchen",
                  "Living_Room",
                  "Pooja_Room",
                  "RO_System",
                  "Study_Room",
                  "Utility_Servant_Room",
                  "Video_Door_Security",
                  "Washroom",
                  "Offers",
                  "Features",
                  "Others_Highlights",
                  "Entrance_Lobby",
                  "Interior_View",
                  "Lift_Lobby",
                  "Name_Plates",
                  "Reception_Area",
                  "Waiting_Lounge",
                  "Aerial_View",
                  "Elevation",
                  "Entrance",
                  "Green_Wall_Vertical_Gardens",
                  "Site_View",
                  "Villas",
                  "Construction_Photo",
                  "Master_Plan",
                  "Project_Theme",
                  "Location_Plan",
                  "Locality_AV"
                ],
                description: "Category of the visual content detected in this image region. Must match one of the predefined categories exactly."
              },
              description: {
                type: "string",
                description: "Brief description of what the image shows"
              },
              bounding_box: {
                type: "object",
                properties: {
                  x: {
                    type: "number",
                    description: "Top-left X coordinate (normalized 0-1 relative to page/image width)"
                  },
                  y: {
                    type: "number",
                    description: "Top-left Y coordinate (normalized 0-1 relative to page/image height)"
                  },
                  width: {
                    type: "number",
                    description: "Width of the region (normalized 0-1)"
                  },
                  height: {
                    type: "number",
                    description: "Height of the region (normalized 0-1)"
                  }
                },
                required: ["x", "y", "width", "height"],
                additionalProperties: false
              },
              is_from_collage: {
                type: "boolean",
                description: "Whether this image was segmented from a collage"
              },
              visual_elements: {
                type: "array",
                items: { type: "string" },
                description: "Key visual elements detected (e.g., sink, toilet, window, rebar, crane, map_pin, floor_plan)"
              },
              confidence: {
                type: "string",
                enum: ["high", "medium", "low"],
                description: "Confidence level of the category classification"
              }
            },
            required: [
              "image_id",
              "content_category",
              "description",
              "bounding_box",
              "is_from_collage",
              "visual_elements",
              "confidence"
            ],
            additionalProperties: false
          }
        },
        summary: {
          type: "object",
          properties: {
            total_images_extracted: { type: "number" },
            categories_found: {
              type: "array",
              items: { type: "string" }
            },
            collage_pages: {
              type: "array",
              items: { type: "number" },
              description: "List of page numbers that contained collages"
            }
          },
          required: ["total_images_extracted", "categories_found", "collage_pages"],
          additionalProperties: false
        }
      },
      required: [
        "document_name",
        "file_type",
        "is_collage",
        "extracted_images",
        "summary"
      ],
      additionalProperties: false
    },
    tags: ["project", "photos", "images", "bounding-box", "collage", "construction", "facilities", "location-map", "extraction", "crop", "zip"],
    outputConfig: {
      useLocalQRDetection: false,
      useVisionMode: true,
      csvColumns: ["document_name", "file_type", "total_pages", "is_collage", "extracted_images", "summary"],
      csvArraySeparator: " | ",
    },
  },
  {
    id: "project-amenities",
    name: "Project Amenities",
    category: "real-estate",
    description: "Extract amenities from project documents using fuzzy matching against a predefined list of 200+ amenity types",
    schema: {
      type: "object",
      properties: {
        amenities: {
          type: "array",
          description: "Extract amenities that are explicitly mentioned in the brochure and match exactly with the predefined enum values. Focus on amenities sections, facilities lists, or amenity overview pages. Only include confirmed amenities that appear in both the document and the enum list. Also try to use fuzzy matching with the enum list if exact match is not possible. If no matching amenities are found, return an empty array.",
          items: {
            type: "string",
            description: "A single amenity from the project. MUST be one of these exact values (use fuzzy matching if source is in regional language): Swimming_Pool, Gymnasium, Club_House, Golf_Course, Heli-Pad, Mini_Theatre, Creche/Day_care, Lounge, Children's_Play_Area, Theatre, EV_Charging_Stations, Rooftop_Lounge, Private_Gardens/Balconies, Terrace_Garden, Landscape_Garden, Park, Natural_Pond, Banquet_Hall, Gazebo, Amphitheatre, Pilates_studios, Jogging_Track, Cycling_Track, Water_Park/Slides, Gaming_Zones, Archery_Range, Forest_Trail, Rock_Climbing_Wall, Badminton_Court, Squash_Court, Basketball_Court, Beach_Volley_Ball_Court, Skating_Rink, Yoga/Meditation_Area, Acupressure_Park, Aerobics_Centre, Shopping_Centre, Grocery_Shop, ATM, Bowling_Alley, Cricket_Pitch, Football_Ground, Volley_Ball_Court, Lawn_Tennis_Court, Restaurant, Cafeteria, Library, Food_Court, Pet_Park, Business_Lounge, Co-Working_Spaces, Conference_Room, Music_Room, Dance_Studio, Art_and_Craft_Studio, Multipurpose_Hall, TOT_-_LOT, Sand_Pit, Nature_Trail, Multipurpose_Court, Sun_Deck, Party_Lawn, Barbecue, Theater_Home, Card_Room, Indoor_Games, Wine_Cellar, Art_Gallery, Theme_Park, Carrom, Chess, Dart_Board, Billiards, Pool_Table, Foosball, Air_Hockey, Table_Tennis, Massage_Room, Jacuzzi, Spa, Ayurvedic_Centre, Doctor_on_Call, Reflexology_Park, Sauna, Clinic, Steam_Room, Medical_Centre, Open_Space, Manicured_Garden, Flower_Garden, Fountain, Pedestrian-Friendly_Zones, Community_Garden/Urban_Farming, Green_Wall_(Vertical_Gardens), Senior_Citizen_Sitout, Sit_Out_Area, Car_Parking, Grade_A_Building, Anti-termite_Treatment, Gated_Community, Paved_Compound, Earthquake_Resistant, Internal_Street_Lights, Vastu_Compliant, Wheelchair_Accessible, Feng_Shui, Society_Office, Well-Maintained_Internal_Roads, Permeable_Pavement, Energy_Efficient_Lightining, Solar_Lighting, Solar_Water_Heating, Solar_Panel, Thermal_Insulation, School, Temple, Community_Hall, Outdoor_Event_Spaces, Fire_NOC, CCTV_Camera_Security, Security_Cabin, Fire_Fighting_Systems, Smoke_Detectors, Gas_Leak_Detectors, 24x7_Security, Video_Door_Security, Biometric/Smart_Card_Access, Fire_Alarm, Emergency_Exits, Boom_Barrier, Intercom_Facilities, Signage_and_Road_Markings, Car-Free_Zones, Ambulance_Service, Panic_Buttons_in_Apartments, Emergency_Evacuation_Chairs, Fall_Detection_Systems_in_Bathrooms, Defibrillators_in_Common_Areas, Cigar_Lounge, Pergola, Reading_Lounge, Waiting_Lounge, Smart_Home_Automation, Piped_Gas, RO_System, Wi-Fi_Connectivity, Wi-Fi_Zones_in_Common_Areas, DTH_Television, Laundry, Laundromat, Changing_Area, Salon, Automated_Car_Wash, Car_wash_area, Milk_Booth, Letter_Box, Name_Plates, Bus_Shelter, Petrol_Pump, Toilet_for_drivers, Concierge_Service, Lift(s), Property_Staff, Entrance_Lobby, Intercom, Maintenance_Staff, DG_Availability, Escalators, Power_Back_up_Lift, 24/7_Power_Backup, Underground_Electric_Cabling, Centralized_Air_Conditioning, Power_Substation, Air_Purification_Systems, Noise_Insulation_in_Apartments, Plumber/Electrician_on_Call, Secretarial_Services, Braille_Signage, Waste_Management, Garbage_Disposal, Sewage_Treatment_Plant, Garbage_Chute, Waste_Segregation_and_Disposal, Recycling_Facilities, Organic_Waste_Converter, Composting_Facilities, 24/7_Water_Supply, Bar/Chill-Out_Lounge, Water_Softener_Plant, Rain_Water_Harvesting, Borewell_Water_Supply, Municipal_Water_Supply, Smart_Water_Meters, Greywater_Recycling, Low_Flow_Fixtures, Bioswales, Ground_Water_Recharging_Systems, Water_Treatment_Plant, Futsal, Video_Gaming_Room, Cabana_Sitting, Golf_Putty, Golf_Simulator, Trampoline, Tree_house, Padel_Court"
          }
        }
      },
      required: ["amenities"],
      additionalProperties: false
    },
    tags: ["amenities", "facilities", "brochure", "project", "enum"],
    outputConfig: {
      useLocalQRDetection: false,
      useVisionMode: false,
      csvColumns: ["amenities"],
      csvArraySeparator: ", ",
    },
  },
  {
    id: "sale-agreement-payment-plans",
    name: "Sale Agreement: Payment Plans",
    category: "real-estate",
    description: "Extract payment plan details from sale agreement documents, including stage-wise milestone breakdowns with specific percentages",
    schema: {
      $schema: "http://json-schema.org/draft-07/schema#",
      type: "object",
      properties: {
        managePaymentPlans: {
          title: "Manage Payment Plans",
          description: "List of payment plans available for the project. Important: Extract only if a detailed, stage-wise payment plan with specific percentages for each milestone is provided in a structured format like a table. Do not extract if the document only mentions the existence of a plan or provides a general format without details.",
          type: "array",
          items: {
            title: "Payment Plan",
            type: "object",
            properties: {
              planName: {
                title: "Plan Name",
                description: "Name of the payment plan in English. If the source is in a regional language, it must be converted to English before storing.",
                type: "string"
              },
              milestones: {
                title: "Milestones",
                description: "Detailed breakdown of the payment plan milestones.",
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    stage: {
                      type: "string",
                      description: "Name of the payment stage/milestone in English. If the source is in a regional language, it must be converted to English before storing."
                    },
                    percentage: {
                      type: "string",
                      description: "The specific, non-cumulative percentage of the total cost due for this single stage (e.g., '15%'). This should not be a running total."
                    }
                  },
                  required: ["stage", "percentage"]
                }
              }
            },
            required: ["planName", "milestones"]
          }
        }
      }
    },
    tags: ["payment", "plan", "milestones", "sale-agreement", "installment", "percentage"],
    outputConfig: {
      useLocalQRDetection: false,
      useVisionMode: false,
      csvColumns: ["managePaymentPlans"],
      csvArraySeparator: " | ",
    },
  },
  {
    id: "custom-blank",
    name: "Custom Schema",
    category: "real-estate",
    description: "Start with a blank schema and build your own structure",
    schema: {
      type: "object",
      properties: {
        field_1: { type: "string", description: "Your first field" }
      },
      required: ["field_1"],
      additionalProperties: false
    },
    tags: ["custom", "blank", "template"],
    outputConfig: {
      useLocalQRDetection: false,
      useVisionMode: false,
      csvColumns: [],
      csvArraySeparator: ", ",
    },
  }
];

export function getTemplatesByCategory(category: string): SchemaTemplate[] {
  if (category === "all") return SCHEMA_TEMPLATES;
  return SCHEMA_TEMPLATES.filter(t => t.category === category);
}

export function searchTemplates(query: string): SchemaTemplate[] {
  const lowerQuery = query.toLowerCase();
  return SCHEMA_TEMPLATES.filter(t => 
    t.name.toLowerCase().includes(lowerQuery) ||
    t.description.toLowerCase().includes(lowerQuery) ||
    t.tags.some(tag => tag.toLowerCase().includes(lowerQuery))
  );
}
