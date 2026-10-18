/**
 * ============================================================================
 * ZENCITY: OPENAPI 3.0 / SWAGGER API SPECIFICATION
 * ============================================================================
 * Complete API documentation covering all public and authenticated endpoints
 * ============================================================================
 */

const swaggerSpec = {
  openapi: '3.0.3',
  info: {
    title: 'ZenCity Municipal Complaint Management & Analytics API',
    version: '1.0.0',
    description:
      'RESTful API for citizen civic reporting, departmental case management, spatial GIS mapping, and municipal analytics. '
      + 'Errors use { success: false, message } with: 400 malformed input or ID, 401 missing/invalid/expired token, '
      + '403 forbidden, 404 not found, 409 state conflict or duplicate, 422 field validation failure, '
      + '503 database or analytics service unavailable.',
    contact: {
      name: 'ZenCity Engineering Team',
      email: 'admin@zencity.local',
    },
    license: {
      name: 'MIT',
      url: 'https://opensource.org/licenses/MIT',
    },
  },
  servers: [
    {
      url: 'http://localhost:5000',
      description: 'Local Development Server',
    },
    {
      url: 'http://localhost/api',
      description: 'Docker Nginx Gateway',
    },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: 'Enter your JWT bearer token in the format: Bearer <token>',
      },
    },
    schemas: {
      SuccessEnvelope: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: true },
          message: { type: 'string', example: 'Operation completed successfully.' },
        },
      },
      ErrorEnvelope: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: false },
          message: { type: 'string', example: 'Descriptive error message explaining the rejection.' },
        },
      },
      User: {
        type: 'object',
        properties: {
          user_id: { type: 'integer', example: 1 },
          name: { type: 'string', example: 'Aarav Sharma' },
          email: { type: 'string', example: 'citizen1@zencity.local' },
          role: { type: 'string', enum: ['CITIZEN', 'OFFICER', 'ADMIN'], example: 'CITIZEN' },
          department_id: { type: 'integer', nullable: true, example: null },
          is_active: { type: 'boolean', example: true },
          created_at: { type: 'string', format: 'date-time' },
        },
      },
      Complaint: {
        type: 'object',
        properties: {
          complaint_id: { type: 'integer', example: 101 },
          title: { type: 'string', example: 'Deep pothole on MG Road' },
          description: { type: 'string', example: 'Large pothole causing vehicular congestion near junction.' },
          priority: { type: 'string', enum: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'], example: 'HIGH' },
          status: { type: 'string', enum: ['SUBMITTED', 'ASSIGNED', 'IN_PROGRESS', 'RESOLVED', 'CLOSED', 'REJECTED'], example: 'SUBMITTED' },
          category_id: { type: 'integer', example: 1 },
          category_name: { type: 'string', example: 'Roads & Footpaths' },
          department_id: { type: 'integer', nullable: true, example: 1 },
          department_name: { type: 'string', example: 'Roads & Infrastructure' },
          ward_id: { type: 'integer', example: 1 },
          ward_name: { type: 'string', example: 'Shivajinagar' },
          zone: { type: 'string', example: 'Central' },
          latitude: { type: 'number', format: 'float', example: 18.5314 },
          longitude: { type: 'number', format: 'float', example: 73.8446 },
          location_text: { type: 'string', example: 'Near Modern High School junction' },
          image: { type: 'string', nullable: true, example: '/uploads/pothole-123.jpg' },
          user_id: { type: 'integer', example: 14 },
          citizen_name: { type: 'string', example: 'Citizen One' },
          assigned_officer_id: { type: 'integer', nullable: true, example: 2 },
          officer_name: { type: 'string', nullable: true, example: 'Officer Road' },
          due_date: { type: 'string', format: 'date-time' },
          created_at: { type: 'string', format: 'date-time' },
          resolved_at: { type: 'string', format: 'date-time', nullable: true },
        },
      },
      Category: {
        type: 'object',
        properties: {
          category_id: { type: 'integer', example: 1 },
          category_name: { type: 'string', example: 'Roads & Footpaths' },
          category_group: { type: 'string', example: 'Infrastructure' },
          default_department_id: { type: 'integer', example: 1 },
          sla_hours_medium: { type: 'integer', example: 96 },
          is_active: { type: 'boolean', example: true },
        },
      },
      Ward: {
        type: 'object',
        properties: {
          ward_id: { type: 'integer', example: 1 },
          ward_name: { type: 'string', example: 'Shivajinagar' },
          zone: { type: 'string', example: 'Central' },
          center_lat: { type: 'number', example: 18.5314 },
          center_lng: { type: 'number', example: 73.8446 },
        },
      },
      Department: {
        type: 'object',
        properties: {
          department_id: { type: 'integer', example: 1 },
          department_name: { type: 'string', example: 'Roads & Infrastructure' },
          contact_email: { type: 'string', example: 'roads@zencity.local' },
          contact_phone: { type: 'string', example: '020-25501001' },
        },
      },
    },
  },
  paths: {
    // ------------------------------------------------------------------------
    // AUTHENTICATION
    // ------------------------------------------------------------------------
    '/api/auth/register': {
      post: {
        summary: 'Register new citizen account',
        tags: ['Authentication'],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name', 'email', 'password'],
                properties: {
                  name: { type: 'string', minLength: 2, maxLength: 100, example: 'Rohan Patil' },
                  email: { type: 'string', format: 'email', example: 'rohan.patil@example.com' },
                  password: { type: 'string', minLength: 6, maxLength: 128, example: 'SecureP@ss123' },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'Registration successful' },
          400: { description: 'Email already registered or validation error' },
          422: { description: 'Malformed payload' },
        },
      },
    },
    '/api/auth/login': {
      post: {
        summary: 'Authenticate user and obtain JWT session token',
        tags: ['Authentication'],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email', 'password'],
                properties: {
                  email: { type: 'string', format: 'email', example: 'citizen1@zencity.local' },
                  password: { type: 'string', example: 'password123' },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Authentication successful with JWT token and user profile' },
          401: { description: 'Invalid email or password' },
          403: { description: 'Account deactivated' },
        },
      },
    },
    '/api/auth/me': {
      get: {
        summary: 'Get authoritative profile for currently authenticated user',
        tags: ['Authentication'],
        security: [{ bearerAuth: [] }],
        responses: {
          200: { description: 'Authenticated profile' },
          401: { description: 'Missing or expired token' },
        },
      },
      patch: {
        summary: 'Update your own name and/or phone (email, role and department are admin-managed)',
        tags: ['Authentication'],
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  name: { type: 'string', minLength: 2, maxLength: 150 },
                  phone: { type: 'string', nullable: true, description: 'Empty string clears the phone number' },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Updated profile' },
          401: { description: 'Missing or expired token' },
          422: { description: 'Invalid name or phone, or nothing to update' },
        },
      },
    },
    '/api/auth/change-password': {
      post: {
        summary: 'Change password; signs out every other session and returns a fresh token',
        tags: ['Authentication'],
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['currentPassword', 'newPassword'],
                properties: {
                  currentPassword: { type: 'string' },
                  newPassword: { type: 'string', minLength: 8, maxLength: 128 },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Password changed; response includes the new token' },
          401: { description: 'Missing or expired token' },
          422: { description: 'Wrong current password, or new password too short/long or unchanged' },
          429: { description: 'Too many attempts' },
        },
      },
    },
    '/api/auth/logout': {
      post: {
        summary: 'Explicitly revoke active JWT bearer session',
        tags: ['Authentication'],
        security: [{ bearerAuth: [] }],
        responses: {
          200: { description: 'Session revoked successfully' },
        },
      },
    },
    '/api/auth/forgot-password': {
      post: {
        summary: 'Request password reset token delivery',
        tags: ['Authentication'],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email'],
                properties: {
                  email: { type: 'string', format: 'email', example: 'citizen1@zencity.local' },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Reset instructions dispatched' },
          503: { description: 'Email delivery provider unavailable' },
        },
      },
    },
    '/api/auth/reset-password': {
      post: {
        summary: 'Consume single-use token and update account password',
        tags: ['Authentication'],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['token', 'newPassword'],
                properties: {
                  token: { type: 'string', example: 'e5f6a7b8...' },
                  newPassword: { type: 'string', minLength: 6, example: 'NewSecretPass123' },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Password reset and stale sessions invalidated' },
          400: { description: 'Invalid or already consumed reset token' },
        },
      },
    },

    // ------------------------------------------------------------------------
    // COMPLAINTS
    // ------------------------------------------------------------------------
    '/api/complaints': {
      get: {
        summary: 'List complaints with role isolation, filters, and pagination',
        tags: ['Complaints'],
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'status', in: 'query', schema: { type: 'string' } },
          { name: 'category_id', in: 'query', schema: { type: 'integer' } },
          { name: 'ward_id', in: 'query', schema: { type: 'integer' } },
          { name: 'priority', in: 'query', schema: { type: 'string' } },
          { name: 'search', in: 'query', schema: { type: 'string' } },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 15 } },
          { name: 'sort_by', in: 'query', schema: { type: 'string', default: 'created_at' } },
          { name: 'sort_order', in: 'query', schema: { type: 'string', enum: ['ASC', 'DESC'], default: 'DESC' } },
          {
            name: 'assigned',
            in: 'query',
            description: 'Officers only: "me" (default) lists their own cases, "all" adds complaints routed to their department',
            schema: { type: 'string', enum: ['me', 'all'], default: 'me' },
          },
        ],
        responses: {
          200: { description: 'Paginated complaints list' },
        },
      },
      post: {
        summary: 'File a new municipal complaint (multipart/form-data with photo)',
        tags: ['Complaints'],
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'multipart/form-data': {
              schema: {
                type: 'object',
                required: ['title', 'description', 'category_id', 'ward_id'],
                properties: {
                  title: { type: 'string', minLength: 3, maxLength: 200 },
                  description: { type: 'string', minLength: 5, maxLength: 2000 },
                  category_id: { type: 'integer' },
                  ward_id: { type: 'integer' },
                  priority: { type: 'string', enum: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'], default: 'MEDIUM' },
                  location_text: { type: 'string' },
                  latitude: { type: 'number', format: 'float' },
                  longitude: { type: 'number', format: 'float' },
                  image: { type: 'string', format: 'binary' },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'Complaint created; the response includes the public tracking_code' },
          422: { description: 'Validation failed or unsupported image mime' },
        },
      },
    },
    '/api/complaints/public/{code}': {
      get: {
        summary: 'Public status lookup by tracking code (no auth; no description, photo, location, officer or remarks)',
        tags: ['Complaints'],
        parameters: [
          { name: 'code', in: 'path', required: true, schema: { type: 'string', pattern: '^[0-9A-Fa-f]{12}$' } },
        ],
        responses: {
          200: { description: 'Status-level docket and status history' },
          400: { description: 'Malformed tracking code' },
          404: { description: 'No complaint matches this tracking code' },
        },
      },
    },
    '/api/complaints/{id}': {
      get: {
        summary: 'Get detailed complaint record with status history timeline',
        tags: ['Complaints'],
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'integer' } },
        ],
        responses: {
          200: { description: 'Complaint details and timeline' },
          403: { description: 'Forbidden (IDOR protection)' },
          404: { description: 'Complaint not found' },
        },
      },
    },
    '/api/complaints/{id}/status': {
      patch: {
        summary: 'Update status of complaint (Officer or Admin)',
        tags: ['Complaints'],
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'integer' } },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['status'],
                properties: {
                  status: { type: 'string', enum: ['ASSIGNED', 'IN_PROGRESS', 'RESOLVED', 'CLOSED', 'REJECTED'] },
                  remarks: { type: 'string', maxLength: 500 },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Status updated' },
          400: { description: 'Invalid state machine transition' },
          403: { description: 'Forbidden (Officer cross-assignment)' },
        },
      },
    },
    '/api/complaints/{id}/assign': {
      patch: {
        summary: 'Assign complaint to department and officer (Admin only)',
        tags: ['Complaints'],
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'integer' } },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['department_id'],
                properties: {
                  department_id: { type: 'integer' },
                  officer_id: { type: 'integer', nullable: true },
                  remarks: { type: 'string' },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Complaint assigned' },
          403: { description: 'Admin privilege required' },
        },
      },
    },
    '/api/complaints/{id}/dispute': {
      post: {
        summary: 'Dispute unsatisfactory complaint resolution and reopen ticket (Citizen only)',
        tags: ['Complaints'],
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'integer' } },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['dispute_reason'],
                properties: {
                  dispute_reason: { type: 'string', minLength: 10, maxLength: 500, example: 'Pothole not filled with asphalt.' },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Complaint reopened to IN_PROGRESS' },
          400: { description: 'Ticket not resolved or already disputed' },
          403: { description: 'Forbidden (IDOR protection)' },
        },
      },
    },

    // ------------------------------------------------------------------------
    // MAP & SPATIAL GIS
    // ------------------------------------------------------------------------
    '/api/map/complaints': {
      get: {
        summary: 'Get geo-tagged complaints pins with optional viewport boundary filters',
        tags: ['Map & GIS'],
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'bounds_north', in: 'query', schema: { type: 'number', format: 'float' }, description: 'Max latitude' },
          { name: 'bounds_south', in: 'query', schema: { type: 'number', format: 'float' }, description: 'Min latitude' },
          { name: 'bounds_east', in: 'query', schema: { type: 'number', format: 'float' }, description: 'Max longitude' },
          { name: 'bounds_west', in: 'query', schema: { type: 'number', format: 'float' }, description: 'Min longitude' },
          { name: 'status', in: 'query', schema: { type: 'string' } },
          { name: 'priority', in: 'query', schema: { type: 'string' } },
          { name: 'category_id', in: 'query', schema: { type: 'integer' } },
          { name: 'ward_id', in: 'query', schema: { type: 'integer' } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 500 } },
        ],
        responses: {
          200: { description: 'Filtered spatial complaint pins' },
        },
      },
    },

    // ------------------------------------------------------------------------
    // ANALYTICS & REPORTING
    // ------------------------------------------------------------------------
    '/api/analytics/summary': {
      get: {
        summary: 'Get high-level municipal KPI summary (Admin only)',
        tags: ['Analytics'],
        security: [{ bearerAuth: [] }],
        responses: {
          200: { description: 'Executive KPIs' },
          403: { description: 'Admin privilege required' },
        },
      },
    },
    '/api/analytics/full': {
      get: {
        summary: 'Get complete JSON analytics payload (Admin only)',
        tags: ['Analytics'],
        security: [{ bearerAuth: [] }],
        responses: {
          200: { description: 'Full analytics payload' },
          403: { description: 'Admin privilege required' },
        },
      },
    },
    '/api/analytics/db-views': {
      get: {
        summary: 'Query pre-aggregated PostgreSQL database views (Admin only)',
        tags: ['Analytics'],
        security: [{ bearerAuth: [] }],
        responses: {
          200: { description: 'Pre-computed relational view datasets' },
        },
      },
    },
    '/api/analytics/refresh': {
      post: {
        summary: 'Trigger Python analytics pipeline re-execution (Admin only)',
        tags: ['Analytics'],
        security: [{ bearerAuth: [] }],
        responses: {
          200: { description: 'Pipeline refreshed' },
          429: { description: 'Refresh in progress' },
        },
      },
    },
    '/api/analytics/export': {
      get: {
        summary: 'Export complaints tabular dataset as CSV (Admin only)',
        tags: ['Analytics'],
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'format', in: 'query', schema: { type: 'string', default: 'csv' } },
          { name: 'from', in: 'query', schema: { type: 'string', format: 'date' }, description: 'Start date (YYYY-MM-DD)' },
          { name: 'to', in: 'query', schema: { type: 'string', format: 'date' }, description: 'End date (YYYY-MM-DD)' },
        ],
        responses: {
          200: {
            description: 'Streaming CSV dataset file download',
            content: { 'text/csv': {} },
          },
          400: { description: 'Unsupported format or invalid date string' },
          403: { description: 'Admin privilege required' },
        },
      },
    },

    // ------------------------------------------------------------------------
    // USER MANAGEMENT
    // ------------------------------------------------------------------------
    '/api/users': {
      get: {
        summary: 'List registered municipal users with role and search filters (Admin only)',
        tags: ['User Management'],
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'role', in: 'query', schema: { type: 'string' } },
          { name: 'search', in: 'query', schema: { type: 'string' } },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 20 } },
        ],
        responses: {
          200: { description: 'Users listing' },
          403: { description: 'Admin privilege required' },
        },
      },
    },
    '/api/users/officers': {
      get: {
        summary: 'List available field officers for complaint allocation (Admin only)',
        tags: ['User Management'],
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'department_id', in: 'query', schema: { type: 'integer' } },
        ],
        responses: {
          200: { description: 'Officers list' },
        },
      },
    },
    '/api/users/{id}': {
      patch: {
        summary: 'Update user account status or role (Admin only)',
        tags: ['User Management'],
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'integer' } },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  is_active: { type: 'boolean' },
                  role: { type: 'string', enum: ['CITIZEN', 'OFFICER', 'ADMIN'] },
                  department_id: { type: 'integer', nullable: true },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'User updated' },
        },
      },
    },

    // ------------------------------------------------------------------------
    // REFERENCE DATA (CATEGORIES, WARDS, DEPARTMENTS)
    // ------------------------------------------------------------------------
    '/api/categories': {
      get: {
        summary: 'List civic complaint categories',
        tags: ['Reference Data'],
        responses: {
          200: { description: 'Categories list' },
        },
      },
      post: {
        summary: 'Create new civic category (Admin only)',
        tags: ['Reference Data'],
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['category_name', 'default_department_id'],
                properties: {
                  category_name: { type: 'string' },
                  category_group: { type: 'string' },
                  default_department_id: { type: 'integer' },
                  sla_hours_medium: { type: 'integer', default: 96 },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'Category created' },
        },
      },
    },
    '/api/categories/{id}': {
      patch: {
        summary: 'Update category details (Admin only)',
        tags: ['Reference Data'],
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: { 200: { description: 'Category updated' } },
      },
    },
    '/api/categories/{id}/status': {
      patch: {
        summary: 'Toggle active status of category with open complaints guard (Admin only)',
        tags: ['Reference Data'],
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: {
          200: { description: 'Status toggled' },
          400: { description: 'Cannot deactivate category with active open complaints' },
        },
      },
    },
    '/api/departments': {
      get: {
        summary: 'List municipal departments',
        tags: ['Reference Data'],
        responses: { 200: { description: 'Departments list' } },
      },
      post: {
        summary: 'Create new municipal department (Admin only)',
        tags: ['Reference Data'],
        security: [{ bearerAuth: [] }],
        responses: { 201: { description: 'Department created' } },
      },
    },
    '/api/wards': {
      get: {
        summary: 'List administrative municipal wards',
        tags: ['Reference Data'],
        responses: { 200: { description: 'Wards list' } },
      },
      post: {
        summary: 'Create new administrative ward (Admin only)',
        tags: ['Reference Data'],
        security: [{ bearerAuth: [] }],
        responses: { 201: { description: 'Ward created' } },
      },
    },
  },
};

module.exports = swaggerSpec;
