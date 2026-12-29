const FIELDS = 'name version entryUrl integrity exposes description tags';

export const MODULE_QUERY = `query FederationModule($name: String!, $range: String) {
	module(name: $name, range: $range) { ${FIELDS} }
}`;

export const MODULES_QUERY = `query FederationModules($filter: ModuleFilter, $first: Int, $after: String) {
	modules(filter: $filter, first: $first, after: $after) {
		nodes { ${FIELDS} }
		pageInfo { hasNextPage endCursor }
	}
}`;
