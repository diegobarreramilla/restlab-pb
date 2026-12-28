const workerpool = require('workerpool');
const { readProjectRoutes, inspectProject } = require('@usebruno/io');

workerpool.worker({ readProjectRoutes, inspectProject });
