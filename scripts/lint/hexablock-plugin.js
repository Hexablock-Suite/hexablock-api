import { definePlugin, defineRule } from 'vite-plus/lint/plugins';

// Reports `new Date()` and `Date()` without arguments. Both read the system
// clock. Code in src/application reads time from the Clock port. Code in
// src/domain takes the instant as a parameter.
const noCurrentDate = defineRule({
  meta: {
    messages: {
      noCurrentDate:
        'Do not read the system clock. The application reads the Clock port; the domain takes the instant as a parameter.',
    },
  },
  create(context) {
    const check = (node) => {
      if (
        node.callee.type === 'Identifier' &&
        node.callee.name === 'Date' &&
        node.arguments.length === 0
      ) {
        context.report({ node, messageId: 'noCurrentDate' });
      }
    };
    return { NewExpression: check, CallExpression: check };
  },
});

// The delivery operations of the value objects. A value object keeps its
// datum private and delivers it to a receiver.
const DELIVERY_OPERATIONS = new Set(['deliverTo', 'deliverKeyTo', 'deliverBoundsTo']);

// Gives the name of a member or of a pattern key when the source states it:
// an identifier or a text literal. A key built at run time gives undefined.
function statedName(key, computed) {
  if (!computed) {
    return key.type === 'Identifier' ? key.name : key.value;
  }
  return key.type === 'Literal' ? key.value : undefined;
}

// Reports every use of a delivery operation of an object: `x.deliverTo(r)`,
// `x['deliverTo'](r)`, `x.deliverTo.call(x, r)`, and a destructuring such as
// `const { deliverTo } = x` or `function f({ deliverTo }) {}`. The config
// enables the rule for src/domain and src/application. Only src/adapters and
// src/infrastructure receive the value of a domain object. The declaration
// of the operation in a class is not a member access or a pattern, so the
// rule accepts it.
// The rule cannot see a key built at run time: `x[n]`, `Reflect.get(x, n)` or a template literal key.
const noDeliveryCall = defineRule({
  meta: {
    messages: {
      noDeliveryCall:
        'Do not use {{name}}() here. Only src/adapters and src/infrastructure receive the value of a domain object. The domain compares with equals() or a business operation; the application passes the object on.',
    },
  },
  create(context) {
    const check = (node, key, computed) => {
      const name = statedName(key, computed);
      if (DELIVERY_OPERATIONS.has(name)) {
        context.report({ node, messageId: 'noDeliveryCall', data: { name } });
      }
    };
    return {
      MemberExpression(node) {
        check(node, node.property, node.computed);
      },
      ObjectPattern(node) {
        for (const property of node.properties) {
          // A rest element has no key.
          if (property.type === 'Property') {
            check(property, property.key, property.computed);
          }
        }
      },
    };
  },
});

// The class members that can be static: a property, a method, an accessor
// and a static block. A static block has no static flag, because it is
// always static.
const STATIC_MEMBERS = new Set([
  'PropertyDefinition',
  'MethodDefinition',
  'AccessorProperty',
  'TSAbstractPropertyDefinition',
  'TSAbstractMethodDefinition',
  'TSAbstractAccessorProperty',
]);

// Reports every static member of a class: a static property, a static method,
// a static accessor and a static block. The config enables the rule for
// test/support/testing-api/. A Testing API is a Builder: it has given, when
// and then steps and no static member. The Object Mother holds the domain
// data of the tests (API-NFR-01, #481).
const noStaticTestingApi = defineRule({
  meta: {
    messages: {
      noStaticTestingApi:
        'A Testing API has no static member. Put the domain data in an Object Mother of test/support/object-mother/, and a constant of a helper in its module.',
    },
  },
  create(context) {
    const check = (node) => {
      if (node.type === 'StaticBlock' || (STATIC_MEMBERS.has(node.type) && node.static)) {
        context.report({ node, messageId: 'noStaticTestingApi' });
      }
    };
    return { ClassBody: (body) => body.body.forEach(check) };
  },
});

// The functions that declare a case of Vitest.
const CASE_FUNCTIONS = new Set(['it', 'test']);

// Gives the name of the function at the root of a callee: `it` for `it`,
// `it.only`, `it.each(rows)` and an `it.each` with a template table.
function rootName(callee) {
  let node = callee;
  for (;;) {
    if (node.type === 'MemberExpression') {
      node = node.object;
    } else if (node.type === 'CallExpression') {
      node = node.callee;
    } else if (node.type === 'TaggedTemplateExpression') {
      node = node.tag;
    } else {
      return node.type === 'Identifier' ? node.name : undefined;
    }
  }
}

// Tells a call of a method whose name starts with `when`, such as
// `api.whenTheEditorUpdatesALevel()`.
function isWhenCall(node) {
  if (node.type !== 'CallExpression' || node.callee.type !== 'MemberExpression') {
    return false;
  }
  const name = statedName(node.callee.property, node.callee.computed);
  return typeof name === 'string' && name.startsWith('when');
}

// Counts the when calls in a node and in every node below it.
function whenCallsIn(node) {
  let count = isWhenCall(node) ? 1 : 0;
  for (const [key, value] of Object.entries(node)) {
    if (key === 'parent') {
      continue;
    }
    for (const child of Array.isArray(value) ? value : [value]) {
      if (child !== null && typeof child === 'object' && typeof child.type === 'string') {
        count += whenCallsIn(child);
      }
    }
  }
  return count;
}

const FUNCTIONS = new Set(['ArrowFunctionExpression', 'FunctionExpression']);

// Reports a case whose function calls more than one method whose name starts
// with `when`. A case is a call of `it` or `test`, with its forms
// `it.only`, `it.skip` and `it.each(rows)`. The config enables the rule for
// the specs of test/ outside test/gates/ and test/support/. A case reads
// Given / When / Then, with one when step (API-NFR-01, #481). The rule counts
// the calls in the source, so a when call in a loop counts once.
const oneWhenPerCase = defineRule({
  meta: {
    messages: {
      oneWhenPerCase:
        'A case calls one when… method, and this case calls {{count}}. Split the case, or make the first step a given… step.',
    },
  },
  create(context) {
    return {
      CallExpression(node) {
        if (!CASE_FUNCTIONS.has(rootName(node.callee))) {
          return;
        }
        for (const argument of node.arguments) {
          if (FUNCTIONS.has(argument.type)) {
            const count = whenCallsIn(argument.body);
            if (count > 1) {
              context.report({ node, messageId: 'oneWhenPerCase', data: { count } });
            }
          }
        }
      },
    };
  },
});

export default definePlugin({
  meta: { name: 'hexablock' },
  rules: {
    'no-current-date': noCurrentDate,
    'no-delivery-call': noDeliveryCall,
    'no-static-testing-api': noStaticTestingApi,
    'one-when-per-case': oneWhenPerCase,
  },
});
