# routejay-converters

The converters package is responsible for converting collections from one format to a Routejay collection.
It can be used as a standalone package or as a part of the Routejay framework.

## Installation

```bash
npm install @routejay/converters
```

## Usage

### Convert Postman collection to Routejay collection

```javascript
const { postmanToRoutejay } = require('@routejay/converters');

// Convert Postman collection to Routejay collection
const routejayCollection = postmanToRoutejay(postmanCollection);
```

### Convert Postman Environment to Routejay Environment

```javascript
const { postmanToRoutejayEnvironment } = require('@routejay/converters');

const routejayEnvironment = postmanToRoutejayEnvironment(postmanEnvironment);
```

### Convert Insomnia collection to Routejay collection

```javascript
const { insomniaToRoutejay } = require('@routejay/converters');

const routejayCollection = insomniaToRoutejay(insomniaCollection);
```

### Convert OpenAPI specification to Routejay collection

```javascript
const { openApiToRoutejay } = require('@routejay/converters');

const routejayCollection = openApiToRoutejay(openApiSpecification);
```

### Convert WSDL file to Routejay collection

```javascript
import { wsdlToRoutejay } from '@routejay/converters';

const routejayCollection = await wsdlToRoutejay(wsdlContent);
```

## Example 

```javascript

const { postmanToRoutejay } = require('@routejay/converters');
const { writeCollection } = require('@routejay/io');
const fs = require('fs/promises');

async function convertPostmanToRoutejay(inputFile, outputDir) {
  const inputData = await fs.readFile(inputFile, 'utf8');

  const collection = await postmanToRoutejay(JSON.parse(inputData));
  // Writes YAML (OpenCollection) files.
  await writeCollection(collection, outputDir);
}

convertPostmanToRoutejay('demo_collection.postman_collection.json', './routejay-collection');

``` 

## WSDL Import Features

The WSDL importer supports the following features:

- **Service Discovery**: Automatically extracts service endpoints from WSDL definitions
- **Operation Mapping**: Converts WSDL operations to Routejay HTTP requests
- **SOAP Envelope Generation**: Creates proper SOAP envelopes for each operation
- **Header Configuration**: Sets up appropriate Content-Type and SOAPAction headers
- **Environment Variables**: Creates environment variables for service base URLs
- **Folder Organization**: Groups operations by port type for better organization

### WSDL Import Example

```javascript
import { wsdlToRoutejay } from '@routejay/converters';
import { writeCollection } from '@routejay/io';
import fs from 'fs/promises';

async function importWSDL() {
  const wsdlContent = await fs.readFile('service.wsdl', 'utf8');

  const collection = await wsdlToRoutejay(wsdlContent);
  // Writes YAML (OpenCollection) files.
  await writeCollection(collection, './soap-collection');
}

importWSDL();
```

### CLI Usage

You can also use the Routejay CLI to import WSDL files:

```bash
# Import WSDL file to a directory
routejay import wsdl --source service.wsdl --output ~/Desktop/soap-collection --collection-name "SOAP Service"

# Import WSDL from URL
routejay import wsdl --source https://example.com/service.wsdl --output ~/Desktop --collection-name "Remote SOAP Service"

# Import WSDL and save as JSON file
routejay import wsdl --source service.wsdl --output-file ~/Desktop/soap-collection.json --collection-name "SOAP Service"
```

## Supported Formats

- **Postman Collections** (v2.1)
- **Insomnia Collections** (v4 and v5)
- **OpenAPI Specifications** (v3.0)
- **WSDL Files** (Web Services Description Language)

## Dependencies

- `lodash` - Utility functions
- `nanoid` - UUID generation
- `js-yaml` - YAML parsing
- `xml2js` - XML parsing for WSDL
- `@routejay/schema` - Schema validation
