module.exports = {
  extends: ['@commitlint/config-conventional'],
  // 120 covers Dependabot headers that include a long package name, version
  // range and group suffix. All other Conventional Commits rules stay intact.
  rules: {
    'header-max-length': [2, 'always', 120],
  },
};
