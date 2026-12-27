import { readExpressRoutes } from './extractors/express';
import { readFastApiRoutes, readFlaskRoutes } from './extractors/python';
import { readSpringRoutes } from './extractors/spring';
import { readAspNetRoutes } from './extractors/aspnet';
import { readNestRoutes } from './extractors/nest';
import { readNextRoutes } from './extractors/next';
import { readDjangoRoutes } from './extractors/django';
import { readGoRoutes } from './extractors/go';
import { readLaravelRoutes } from './extractors/laravel';
import { readRailsRoutes } from './extractors/rails';

/**
 * The backend frameworks whose routes can be read from source code. `isUsedBy` looks at the files that
 * name a project's dependencies. `completeDescription` says how the framework can publish a description
 * of its own, which knows bodies and parameters that reading the code cannot: either the address where a
 * running server serves it, or the package that would make it do so.
 */

const named = (manifests, fileName, pattern) => manifests.some((file) => fileName.test(file.path.split('/').pop()) && pattern.test(file.content));

const PYTHON_MANIFEST = /^(requirements[\w.-]*\.txt|pyproject\.toml|Pipfile|setup\.py)$/;
const JVM_MANIFEST = /^(pom\.xml|build\.gradle(\.kts)?)$/;
const CSPROJ = /\.csproj$/;

const FRAMEWORKS = [
  {
    id: 'express',
    name: 'Express',
    read: readExpressRoutes,
    isUsedBy: (manifests) => named(manifests, /^package\.json$/, /"express"\s*:/),
    completeDescription: () => null
  },
  {
    id: 'aspnet',
    name: 'ASP.NET Core',
    read: readAspNetRoutes,
    isUsedBy: (manifests) => named(manifests, CSPROJ, /Microsoft\.NET\.Sdk\.Web|Microsoft\.AspNetCore/),
    completeDescription: (manifests) => {
      if (named(manifests, CSPROJ, /Swashbuckle\.AspNetCore/)) return { servedAt: '/swagger/v1/swagger.json' };
      if (named(manifests, CSPROJ, /Microsoft\.AspNetCore\.OpenApi/)) return { servedAt: '/openapi/v1.json' };
      return { addPackage: 'Swashbuckle.AspNetCore' };
    }
  },
  {
    id: 'fastapi',
    name: 'FastAPI',
    read: readFastApiRoutes,
    isUsedBy: (manifests) => named(manifests, PYTHON_MANIFEST, /\bfastapi\b/i),
    completeDescription: () => ({ servedAt: '/openapi.json' })
  },
  {
    id: 'spring',
    name: 'Spring Boot',
    read: readSpringRoutes,
    isUsedBy: (manifests) => named(manifests, JVM_MANIFEST, /spring-boot/),
    completeDescription: (manifests) =>
      named(manifests, JVM_MANIFEST, /springdoc-openapi/) ? { servedAt: '/v3/api-docs' } : { addPackage: 'org.springdoc:springdoc-openapi-starter-webmvc-ui' }
  },
  {
    id: 'flask',
    name: 'Flask',
    read: readFlaskRoutes,
    isUsedBy: (manifests) => named(manifests, PYTHON_MANIFEST, /\bflask\b/i),
    completeDescription: () => null
  },
  {
    id: 'nestjs',
    name: 'NestJS',
    read: readNestRoutes,
    isUsedBy: (manifests) => named(manifests, /^package\.json$/, /"@nestjs\/core"\s*:/),
    // With `@nestjs/swagger` already there, the address is whatever the project chose in `SwaggerModule.setup`.
    completeDescription: (manifests) => (named(manifests, /^package\.json$/, /"@nestjs\/swagger"\s*:/) ? null : { addPackage: '@nestjs/swagger' })
  },
  {
    id: 'nextjs',
    name: 'Next.js',
    read: readNextRoutes,
    // Most Next.js projects have pages and no API, so having it installed says nothing about routes.
    isUsedBy: () => false,
    completeDescription: () => null
  },
  {
    id: 'django',
    name: 'Django',
    read: readDjangoRoutes,
    isUsedBy: (manifests) => named(manifests, PYTHON_MANIFEST, /\bdjango\b/i),
    completeDescription: (manifests) =>
      named(manifests, PYTHON_MANIFEST, /\bdjangorestframework\b/i) && !named(manifests, PYTHON_MANIFEST, /\bdrf-(spectacular|yasg)\b/i) ? { addPackage: 'drf-spectacular' } : null
  },
  {
    id: 'go',
    name: 'Go',
    read: readGoRoutes,
    isUsedBy: (manifests) => named(manifests, /^go\.mod$/, /gin-gonic\/gin|labstack\/echo|gofiber\/fiber|go-chi\/chi|gorilla\/mux/),
    completeDescription: () => null
  },
  {
    id: 'laravel',
    name: 'Laravel',
    read: readLaravelRoutes,
    isUsedBy: (manifests) => named(manifests, /^composer\.json$/, /"laravel\/(lumen-)?framework"\s*:/),
    completeDescription: (manifests) => (named(manifests, /^composer\.json$/, /"dedoc\/scramble"\s*:/) ? { servedAt: '/docs/api.json' } : null)
  },
  {
    id: 'rails',
    name: 'Ruby on Rails',
    read: readRailsRoutes,
    isUsedBy: (manifests) => named(manifests, /^Gemfile$/, /\bgem\s+['"]rails['"]/),
    completeDescription: () => null
  }
];

export { FRAMEWORKS };
