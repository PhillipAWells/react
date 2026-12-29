// Built by the tests with `federatedRemote`; its React comes from the host.
import * as React from 'react';
import { useContext, useState, type Context } from 'react';

export const reactExports = Object.keys(React).sort();

export default function Counter({ context }: { context: Context<string> }) {
	const host = useContext(context);
	const [count, setCount] = useState(0);
	return (
		<button onClick={() => setCount(count + 1)}>
			{host} {count}
		</button>
	);
}
