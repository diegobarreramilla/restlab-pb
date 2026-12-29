const workerpool = require('workerpool');
const { readProjectRoutes, inspectProject } = require('@routejay/io');

workerpool.worker({ readProjectRoutes, inspectProject });
