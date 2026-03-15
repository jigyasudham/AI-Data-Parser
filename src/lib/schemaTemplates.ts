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
  // ─── Finance ────────────────────────────────────────────────────────────────
  {
    id: "invoice",
    name: "Invoice",
    category: "finance",
    description: "Extract invoice number, vendor details, line items, taxes, and totals from invoices or bills",
    schema: {
      type: "object",
      properties: {
        invoice_number: { type: "string", description: "Invoice or bill number" },
        invoice_date: { type: "string", description: "Date on the invoice (ISO 8601 preferred)" },
        due_date: { anyOf: [{ type: "string" }, { type: "null" }], description: "Payment due date" },
        vendor: {
          type: "object",
          properties: {
            name: { type: "string" },
            address: { anyOf: [{ type: "string" }, { type: "null" }] },
            tax_id: { anyOf: [{ type: "string" }, { type: "null" }] },
            email: { anyOf: [{ type: "string" }, { type: "null" }] }
          },
          required: ["name"],
          additionalProperties: false
        },
        bill_to: {
          type: "object",
          properties: {
            name: { type: "string" },
            address: { anyOf: [{ type: "string" }, { type: "null" }] }
          },
          required: ["name"],
          additionalProperties: false
        },
        line_items: {
          type: "array",
          items: {
            type: "object",
            properties: {
              description: { type: "string" },
              quantity: { anyOf: [{ type: "number" }, { type: "null" }] },
              unit_price: { anyOf: [{ type: "number" }, { type: "null" }] },
              amount: { anyOf: [{ type: "number" }, { type: "null" }] }
            },
            required: ["description"],
            additionalProperties: false
          }
        },
        subtotal: { anyOf: [{ type: "number" }, { type: "null" }] },
        tax_amount: { anyOf: [{ type: "number" }, { type: "null" }] },
        total_amount: { type: "number", description: "Final total including tax" },
        currency: { anyOf: [{ type: "string" }, { type: "null" }], description: "e.g. USD, EUR, INR" },
        payment_terms: { anyOf: [{ type: "string" }, { type: "null" }] },
        notes: { anyOf: [{ type: "string" }, { type: "null" }] }
      },
      required: ["invoice_number", "invoice_date", "vendor", "total_amount"],
      additionalProperties: false
    },
    tags: ["invoice", "bill", "finance", "vendor", "payment"],
    outputConfig: {
      useLocalQRDetection: false,
      useVisionMode: true,
      systemPrompt: "Extract all invoice data precisely. For amounts, return numbers without currency symbols. For dates, use YYYY-MM-DD format where possible.",
      csvColumns: ["invoice_number", "invoice_date", "due_date", "vendor", "bill_to", "line_items", "subtotal", "tax_amount", "total_amount", "currency"],
      csvArraySeparator: "\n"
    }
  },

  {
    id: "bank-statement",
    name: "Bank Statement Summary",
    category: "finance",
    description: "Extract account details, opening/closing balances, and transaction list from bank statements",
    schema: {
      type: "object",
      properties: {
        account_holder: { type: "string" },
        account_number: { anyOf: [{ type: "string" }, { type: "null" }], description: "Masked or partial account number" },
        bank_name: { type: "string" },
        statement_period: {
          type: "object",
          properties: {
            from: { type: "string" },
            to: { type: "string" }
          },
          required: ["from", "to"],
          additionalProperties: false
        },
        opening_balance: { type: "number" },
        closing_balance: { type: "number" },
        total_credits: { anyOf: [{ type: "number" }, { type: "null" }] },
        total_debits: { anyOf: [{ type: "number" }, { type: "null" }] },
        currency: { anyOf: [{ type: "string" }, { type: "null" }] },
        transactions: {
          type: "array",
          items: {
            type: "object",
            properties: {
              date: { type: "string" },
              description: { type: "string" },
              debit: { anyOf: [{ type: "number" }, { type: "null" }] },
              credit: { anyOf: [{ type: "number" }, { type: "null" }] },
              balance: { anyOf: [{ type: "number" }, { type: "null" }] }
            },
            required: ["date", "description"],
            additionalProperties: false
          }
        }
      },
      required: ["account_holder", "bank_name", "statement_period", "opening_balance", "closing_balance"],
      additionalProperties: false
    },
    tags: ["bank", "statement", "finance", "transactions", "account"],
    outputConfig: {
      useLocalQRDetection: false,
      useVisionMode: true,
      systemPrompt: "Extract bank statement data. For partial or masked account numbers, return as-is. Return amounts as numbers without currency symbols.",
      csvColumns: ["account_holder", "account_number", "bank_name", "statement_period", "opening_balance", "closing_balance", "total_credits", "total_debits", "currency"],
      csvArraySeparator: "\n"
    }
  },

  // ─── Legal ──────────────────────────────────────────────────────────────────
  {
    id: "contract",
    name: "Contract / Agreement",
    category: "legal",
    description: "Extract parties, effective date, term, key obligations, and clauses from legal agreements",
    schema: {
      type: "object",
      properties: {
        document_title: { type: "string", description: "Title of the agreement" },
        parties: {
          type: "array",
          items: {
            type: "object",
            properties: {
              role: { type: "string", description: "e.g. Buyer, Seller, Service Provider, Client" },
              name: { type: "string" },
              address: { anyOf: [{ type: "string" }, { type: "null" }] },
              representative: { anyOf: [{ type: "string" }, { type: "null" }] }
            },
            required: ["role", "name"],
            additionalProperties: false
          }
        },
        effective_date: { anyOf: [{ type: "string" }, { type: "null" }] },
        expiry_date: { anyOf: [{ type: "string" }, { type: "null" }] },
        governing_law: { anyOf: [{ type: "string" }, { type: "null" }], description: "Jurisdiction" },
        contract_value: { anyOf: [{ type: "number" }, { type: "null" }] },
        currency: { anyOf: [{ type: "string" }, { type: "null" }] },
        payment_terms: { anyOf: [{ type: "string" }, { type: "null" }] },
        key_obligations: {
          type: "array",
          items: {
            type: "object",
            properties: {
              party: { type: "string" },
              obligation: { type: "string" }
            },
            required: ["party", "obligation"],
            additionalProperties: false
          }
        },
        termination_conditions: { anyOf: [{ type: "string" }, { type: "null" }] },
        dispute_resolution: { anyOf: [{ type: "string" }, { type: "null" }] },
        signatures: {
          type: "array",
          items: {
            type: "object",
            properties: {
              signatory: { type: "string" },
              date: { anyOf: [{ type: "string" }, { type: "null" }] }
            },
            required: ["signatory"],
            additionalProperties: false
          }
        }
      },
      required: ["document_title", "parties"],
      additionalProperties: false
    },
    tags: ["contract", "agreement", "legal", "parties", "obligations"],
    outputConfig: {
      useLocalQRDetection: false,
      useVisionMode: false,
      systemPrompt: "Extract contract details precisely. For dates, use YYYY-MM-DD format. Identify each party's role based on context (buyer/seller, employer/employee, etc.).",
      csvColumns: ["document_title", "parties", "effective_date", "expiry_date", "governing_law", "contract_value", "currency", "payment_terms", "key_obligations", "termination_conditions"],
      csvArraySeparator: "\n"
    }
  },

  // ─── Healthcare ─────────────────────────────────────────────────────────────
  {
    id: "medical-report",
    name: "Medical Report",
    category: "healthcare",
    description: "Extract patient info, diagnosis, prescribed medications, lab values, and follow-up instructions",
    schema: {
      type: "object",
      properties: {
        report_date: { anyOf: [{ type: "string" }, { type: "null" }] },
        report_type: { type: "string", description: "e.g. Discharge Summary, Lab Report, Radiology, Prescription" },
        patient: {
          type: "object",
          properties: {
            name: { anyOf: [{ type: "string" }, { type: "null" }] },
            age: { anyOf: [{ type: "number" }, { type: "null" }] },
            gender: { anyOf: [{ type: "string" }, { type: "null" }] },
            patient_id: { anyOf: [{ type: "string" }, { type: "null" }] }
          },
          additionalProperties: false
        },
        attending_physician: { anyOf: [{ type: "string" }, { type: "null" }] },
        facility: { anyOf: [{ type: "string" }, { type: "null" }] },
        diagnosis: {
          type: "array",
          items: { type: "string" },
          description: "Primary and secondary diagnoses"
        },
        medications: {
          type: "array",
          items: {
            type: "object",
            properties: {
              name: { type: "string" },
              dosage: { anyOf: [{ type: "string" }, { type: "null" }] },
              frequency: { anyOf: [{ type: "string" }, { type: "null" }] },
              duration: { anyOf: [{ type: "string" }, { type: "null" }] }
            },
            required: ["name"],
            additionalProperties: false
          }
        },
        lab_results: {
          type: "array",
          items: {
            type: "object",
            properties: {
              test_name: { type: "string" },
              value: { type: "string" },
              unit: { anyOf: [{ type: "string" }, { type: "null" }] },
              reference_range: { anyOf: [{ type: "string" }, { type: "null" }] },
              flag: { anyOf: [{ type: "string" }, { type: "null" }], description: "e.g. HIGH, LOW, NORMAL" }
            },
            required: ["test_name", "value"],
            additionalProperties: false
          }
        },
        follow_up: { anyOf: [{ type: "string" }, { type: "null" }] },
        notes: { anyOf: [{ type: "string" }, { type: "null" }] }
      },
      required: ["report_type"],
      additionalProperties: false
    },
    tags: ["medical", "health", "patient", "diagnosis", "prescription", "lab"],
    outputConfig: {
      useLocalQRDetection: false,
      useVisionMode: true,
      systemPrompt: "Extract medical data carefully and accurately. Do not infer or hallucinate values. If a field is not present, return null.",
      csvColumns: ["report_date", "report_type", "patient", "attending_physician", "facility", "diagnosis", "medications", "lab_results", "follow_up"],
      csvArraySeparator: "\n"
    }
  },

  // ─── HR / Recruitment ───────────────────────────────────────────────────────
  {
    id: "resume",
    name: "Resume / CV",
    category: "hr",
    description: "Extract name, contact info, work experience, education, and skills from resumes or CVs",
    schema: {
      type: "object",
      properties: {
        full_name: { type: "string" },
        email: { anyOf: [{ type: "string" }, { type: "null" }] },
        phone: { anyOf: [{ type: "string" }, { type: "null" }] },
        location: { anyOf: [{ type: "string" }, { type: "null" }] },
        linkedin: { anyOf: [{ type: "string" }, { type: "null" }] },
        summary: { anyOf: [{ type: "string" }, { type: "null" }], description: "Professional summary or objective" },
        total_experience_years: { anyOf: [{ type: "number" }, { type: "null" }] },
        work_experience: {
          type: "array",
          items: {
            type: "object",
            properties: {
              company: { type: "string" },
              title: { type: "string" },
              start_date: { anyOf: [{ type: "string" }, { type: "null" }] },
              end_date: { anyOf: [{ type: "string" }, { type: "null" }], description: "null if current" },
              is_current: { anyOf: [{ type: "boolean" }, { type: "null" }] },
              responsibilities: {
                type: "array",
                items: { type: "string" }
              }
            },
            required: ["company", "title"],
            additionalProperties: false
          }
        },
        education: {
          type: "array",
          items: {
            type: "object",
            properties: {
              institution: { type: "string" },
              degree: { anyOf: [{ type: "string" }, { type: "null" }] },
              field_of_study: { anyOf: [{ type: "string" }, { type: "null" }] },
              graduation_year: { anyOf: [{ type: "number" }, { type: "null" }] }
            },
            required: ["institution"],
            additionalProperties: false
          }
        },
        skills: {
          type: "array",
          items: { type: "string" },
          description: "Technical and soft skills"
        },
        certifications: {
          type: "array",
          items: { type: "string" }
        },
        languages: {
          type: "array",
          items: { type: "string" }
        }
      },
      required: ["full_name"],
      additionalProperties: false
    },
    tags: ["resume", "cv", "hr", "recruitment", "candidate", "skills"],
    outputConfig: {
      useLocalQRDetection: false,
      useVisionMode: false,
      systemPrompt: "Extract resume data accurately. For total_experience_years, calculate from work history if not stated explicitly. List skills as individual items.",
      csvColumns: ["full_name", "email", "phone", "location", "total_experience_years", "summary", "work_experience", "education", "skills", "certifications"],
      csvArraySeparator: "\n"
    }
  },

  {
    id: "job-posting",
    name: "Job Posting",
    category: "hr",
    description: "Extract role title, company, requirements, responsibilities, and compensation from job descriptions",
    schema: {
      type: "object",
      properties: {
        job_title: { type: "string" },
        company_name: { type: "string" },
        location: { anyOf: [{ type: "string" }, { type: "null" }] },
        employment_type: { anyOf: [{ type: "string" }, { type: "null" }], description: "e.g. Full-time, Part-time, Contract, Remote" },
        department: { anyOf: [{ type: "string" }, { type: "null" }] },
        experience_required: { anyOf: [{ type: "string" }, { type: "null" }], description: "e.g. 3-5 years" },
        salary_range: { anyOf: [{ type: "string" }, { type: "null" }] },
        responsibilities: {
          type: "array",
          items: { type: "string" }
        },
        required_skills: {
          type: "array",
          items: { type: "string" }
        },
        preferred_skills: {
          type: "array",
          items: { type: "string" }
        },
        education_requirement: { anyOf: [{ type: "string" }, { type: "null" }] },
        benefits: {
          type: "array",
          items: { type: "string" }
        },
        application_deadline: { anyOf: [{ type: "string" }, { type: "null" }] }
      },
      required: ["job_title", "company_name"],
      additionalProperties: false
    },
    tags: ["job", "recruitment", "hr", "hiring", "role", "jd"],
    outputConfig: {
      useLocalQRDetection: false,
      useVisionMode: false,
      systemPrompt: "Extract job posting details. List each responsibility and skill as a separate item in the array.",
      csvColumns: ["job_title", "company_name", "location", "employment_type", "department", "experience_required", "salary_range", "required_skills", "preferred_skills", "education_requirement"],
      csvArraySeparator: "\n"
    }
  },

  // ─── Academic / Research ────────────────────────────────────────────────────
  {
    id: "research-paper",
    name: "Research Paper",
    category: "academic",
    description: "Extract title, authors, abstract, methodology, findings, and references from academic papers",
    schema: {
      type: "object",
      properties: {
        title: { type: "string" },
        authors: {
          type: "array",
          items: { type: "string" }
        },
        publication_date: { anyOf: [{ type: "string" }, { type: "null" }] },
        journal_or_conference: { anyOf: [{ type: "string" }, { type: "null" }] },
        doi: { anyOf: [{ type: "string" }, { type: "null" }] },
        abstract: { anyOf: [{ type: "string" }, { type: "null" }] },
        keywords: {
          type: "array",
          items: { type: "string" }
        },
        methodology: { anyOf: [{ type: "string" }, { type: "null" }] },
        key_findings: {
          type: "array",
          items: { type: "string" }
        },
        datasets_used: {
          type: "array",
          items: { type: "string" }
        },
        conclusion: { anyOf: [{ type: "string" }, { type: "null" }] },
        future_work: { anyOf: [{ type: "string" }, { type: "null" }] },
        citation_count: { anyOf: [{ type: "number" }, { type: "null" }] }
      },
      required: ["title", "authors"],
      additionalProperties: false
    },
    tags: ["research", "paper", "academic", "journal", "study"],
    outputConfig: {
      useLocalQRDetection: false,
      useVisionMode: false,
      systemPrompt: "Extract research paper metadata and content. For key_findings, list each finding as a separate concise statement. For abstract and conclusion, return verbatim text.",
      csvColumns: ["title", "authors", "publication_date", "journal_or_conference", "doi", "abstract", "keywords", "methodology", "key_findings", "conclusion"],
      csvArraySeparator: "\n"
    }
  },

  // ─── Real Estate (generic) ──────────────────────────────────────────────────
  {
    id: "property-listing",
    name: "Property Listing",
    category: "real-estate",
    description: "Extract property details, pricing, amenities, and contact information from property listings or brochures",
    schema: {
      type: "object",
      properties: {
        property_name: { type: "string" },
        property_type: { type: "string", description: "e.g. Apartment, Villa, Office, Plot, Commercial" },
        developer_or_seller: { anyOf: [{ type: "string" }, { type: "null" }] },
        location: {
          type: "object",
          properties: {
            address: { anyOf: [{ type: "string" }, { type: "null" }] },
            city: { anyOf: [{ type: "string" }, { type: "null" }] },
            state: { anyOf: [{ type: "string" }, { type: "null" }] },
            landmark: { anyOf: [{ type: "string" }, { type: "null" }] }
          },
          additionalProperties: false
        },
        configurations: {
          type: "array",
          items: {
            type: "object",
            properties: {
              unit_type: { type: "string", description: "e.g. 2BHK, 3BHK, Studio" },
              area_sqft: { anyOf: [{ type: "number" }, { type: "null" }] },
              price: { anyOf: [{ type: "number" }, { type: "null" }] }
            },
            required: ["unit_type"],
            additionalProperties: false
          }
        },
        total_units: { anyOf: [{ type: "number" }, { type: "null" }] },
        possession_date: { anyOf: [{ type: "string" }, { type: "null" }] },
        amenities: {
          type: "array",
          items: { type: "string" }
        },
        registration_number: { anyOf: [{ type: "string" }, { type: "null" }], description: "Any regulatory or registration number" },
        contact: {
          type: "object",
          properties: {
            phone: { anyOf: [{ type: "string" }, { type: "null" }] },
            email: { anyOf: [{ type: "string" }, { type: "null" }] },
            website: { anyOf: [{ type: "string" }, { type: "null" }] }
          },
          additionalProperties: false
        }
      },
      required: ["property_name", "property_type"],
      additionalProperties: false
    },
    tags: ["real-estate", "property", "listing", "housing", "developer"],
    outputConfig: {
      useLocalQRDetection: true,
      useVisionMode: true,
      systemPrompt: "Extract property listing details. For price, return as a number without currency symbols or commas. List each amenity as a separate array item.",
      csvColumns: ["property_name", "property_type", "developer_or_seller", "location", "configurations", "total_units", "possession_date", "amenities", "registration_number"],
      csvArraySeparator: "\n"
    }
  },

  // ─── E-Commerce / Product ───────────────────────────────────────────────────
  {
    id: "product-catalog",
    name: "Product Catalog Entry",
    category: "e-commerce",
    description: "Extract product name, specifications, pricing, and availability from product sheets or catalogs",
    schema: {
      type: "object",
      properties: {
        product_name: { type: "string" },
        brand: { anyOf: [{ type: "string" }, { type: "null" }] },
        sku: { anyOf: [{ type: "string" }, { type: "null" }], description: "Stock-keeping unit or product code" },
        category: { anyOf: [{ type: "string" }, { type: "null" }] },
        description: { anyOf: [{ type: "string" }, { type: "null" }] },
        specifications: {
          type: "array",
          items: {
            type: "object",
            properties: {
              attribute: { type: "string" },
              value: { type: "string" }
            },
            required: ["attribute", "value"],
            additionalProperties: false
          }
        },
        price: { anyOf: [{ type: "number" }, { type: "null" }] },
        currency: { anyOf: [{ type: "string" }, { type: "null" }] },
        availability: { anyOf: [{ type: "string" }, { type: "null" }], description: "e.g. In Stock, Out of Stock, Made to Order" },
        warranty: { anyOf: [{ type: "string" }, { type: "null" }] },
        certifications: {
          type: "array",
          items: { type: "string" }
        }
      },
      required: ["product_name"],
      additionalProperties: false
    },
    tags: ["product", "catalog", "e-commerce", "sku", "specifications"],
    outputConfig: {
      useLocalQRDetection: true,
      useVisionMode: true,
      systemPrompt: "Extract product catalog data precisely. List each specification as a separate attribute-value pair. For price, return as a number without currency symbols.",
      csvColumns: ["product_name", "brand", "sku", "category", "description", "specifications", "price", "currency", "availability", "warranty"],
      csvArraySeparator: "\n"
    }
  },

  // ─── News / Media ───────────────────────────────────────────────────────────
  {
    id: "news-article",
    name: "News Article",
    category: "media",
    description: "Extract headline, author, publication date, summary, entities, and sentiment from news articles",
    schema: {
      type: "object",
      properties: {
        headline: { type: "string" },
        author: { anyOf: [{ type: "string" }, { type: "null" }] },
        publication: { anyOf: [{ type: "string" }, { type: "null" }] },
        publication_date: { anyOf: [{ type: "string" }, { type: "null" }] },
        category: { anyOf: [{ type: "string" }, { type: "null" }], description: "e.g. Business, Technology, Politics, Sports" },
        summary: { type: "string", description: "2-3 sentence summary of the article" },
        key_entities: {
          type: "object",
          properties: {
            people: { type: "array", items: { type: "string" } },
            organizations: { type: "array", items: { type: "string" } },
            locations: { type: "array", items: { type: "string" } }
          },
          additionalProperties: false
        },
        key_facts: {
          type: "array",
          items: { type: "string" },
          description: "Bullet-point facts from the article"
        },
        sentiment: { anyOf: [{ type: "string" }, { type: "null" }], description: "positive, negative, or neutral" },
        tags: {
          type: "array",
          items: { type: "string" }
        }
      },
      required: ["headline", "summary"],
      additionalProperties: false
    },
    tags: ["news", "article", "media", "journalism", "nlp"],
    outputConfig: {
      useLocalQRDetection: false,
      useVisionMode: false,
      systemPrompt: "Extract article data. For sentiment, classify as 'positive', 'negative', or 'neutral' based on tone. For key_facts, list the most important factual statements.",
      csvColumns: ["headline", "author", "publication", "publication_date", "category", "summary", "sentiment", "key_entities", "key_facts", "tags"],
      csvArraySeparator: "\n"
    }
  },

  // ─── Logistics ──────────────────────────────────────────────────────────────
  {
    id: "purchase-order",
    name: "Purchase Order",
    category: "logistics",
    description: "Extract PO number, buyer/supplier details, ordered items, delivery terms, and totals from purchase orders",
    schema: {
      type: "object",
      properties: {
        po_number: { type: "string", description: "Purchase order number" },
        po_date: { anyOf: [{ type: "string" }, { type: "null" }] },
        buyer: {
          type: "object",
          properties: {
            name: { type: "string" },
            address: { anyOf: [{ type: "string" }, { type: "null" }] },
            contact: { anyOf: [{ type: "string" }, { type: "null" }] }
          },
          required: ["name"],
          additionalProperties: false
        },
        supplier: {
          type: "object",
          properties: {
            name: { type: "string" },
            address: { anyOf: [{ type: "string" }, { type: "null" }] }
          },
          required: ["name"],
          additionalProperties: false
        },
        delivery_date: { anyOf: [{ type: "string" }, { type: "null" }] },
        delivery_address: { anyOf: [{ type: "string" }, { type: "null" }] },
        items: {
          type: "array",
          items: {
            type: "object",
            properties: {
              item_code: { anyOf: [{ type: "string" }, { type: "null" }] },
              description: { type: "string" },
              quantity: { type: "number" },
              unit: { anyOf: [{ type: "string" }, { type: "null" }] },
              unit_price: { anyOf: [{ type: "number" }, { type: "null" }] },
              total: { anyOf: [{ type: "number" }, { type: "null" }] }
            },
            required: ["description", "quantity"],
            additionalProperties: false
          }
        },
        total_amount: { anyOf: [{ type: "number" }, { type: "null" }] },
        currency: { anyOf: [{ type: "string" }, { type: "null" }] },
        payment_terms: { anyOf: [{ type: "string" }, { type: "null" }] },
        special_instructions: { anyOf: [{ type: "string" }, { type: "null" }] }
      },
      required: ["po_number", "buyer", "supplier", "items"],
      additionalProperties: false
    },
    tags: ["purchase-order", "po", "procurement", "logistics", "supply-chain"],
    outputConfig: {
      useLocalQRDetection: true,
      useVisionMode: true,
      systemPrompt: "Extract purchase order data accurately. For amounts, return numbers without currency symbols or commas.",
      csvColumns: ["po_number", "po_date", "buyer", "supplier", "delivery_date", "items", "total_amount", "currency", "payment_terms"],
      csvArraySeparator: "\n"
    }
  }
];

// ─── Utility functions ───────────────────────────────────────────────────────

/** Return all templates, or filter by category if not "all" */
export function getTemplatesByCategory(category: string): SchemaTemplate[] {
  if (category === "all") return SCHEMA_TEMPLATES;
  return SCHEMA_TEMPLATES.filter((t) => t.category === category);
}

/** Search templates by name, description, or tags */
export function searchTemplates(query: string): SchemaTemplate[] {
  const q = query.toLowerCase().trim();
  if (!q) return SCHEMA_TEMPLATES;
  return SCHEMA_TEMPLATES.filter(
    (t) =>
      t.name.toLowerCase().includes(q) ||
      t.description.toLowerCase().includes(q) ||
      t.tags.some((tag) => tag.toLowerCase().includes(q)) ||
      t.category.toLowerCase().includes(q)
  );
}
