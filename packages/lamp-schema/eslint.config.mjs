import root, { domainRestrictions } from '../../eslint.config.mjs';

export default [...root, { ...domainRestrictions, files: ['src/**/*.ts'] }];
