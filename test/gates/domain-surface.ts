import { readdirSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import ts from 'typescript';

const ROOT = resolve(import.meta.dirname, '../..');

// The checker needs only the types of the given files and of their imports.
const COMPILER_OPTIONS: ts.CompilerOptions = {
  target: ts.ScriptTarget.ES2023,
  module: ts.ModuleKind.NodeNext,
  moduleResolution: ts.ModuleResolutionKind.NodeNext,
  strict: true,
  noEmit: true,
  skipLibCheck: true,
  types: [],
};

// A method whose name starts with get is a getter (class of 2026-11-09).
const GET_METHOD = /^get/;

// Calls that copy their argument. A method that returns one of these over a
// stored part gives that part under another name (decision 15, #397).
const COPY_CONSTRUCTORS = new Set(['Set', 'Map']);
const COPY_FUNCTIONS = new Set(['Array.from', 'structuredClone']);

// A value object delivers its datum to a receiver of the border. The
// delivery passes a primitive on purpose (decision 15), so the gate accepts
// these declarations. Rule R-no-delivery-call keeps their calls out of the core.
const DELIVERY_OPERATIONS = new Set(['deliverTo', 'deliverKeyTo', 'deliverBoundsTo']);

// An aggregate root is built only by its factories (#91, decisions 2, 4 and
// 16 of docs/architecture/classes.md), so its constructor is private. A new
// root joins this list. The gate fails when src/domain no longer declares a
// listed root, so a rename cannot turn the check off.
export const AGGREGATE_ROOTS: readonly string[] = ['User', 'PlayerProgress', 'LevelDefinition'];

// #96 replaced snapshot() with deliverTo(): a domain type gives its parts only
// through a delivery to a receiver of the border (decision 15).
const SNAPSHOT_METHOD = 'snapshot';

type Signature = ts.SignatureDeclaration;

// Gives every .ts file under a folder of the repository, as a path from the
// repository root with forward slashes, in sorted order.
export function typeScriptFilesIn(directory: string): string[] {
  return readdirSync(resolve(ROOT, directory), { recursive: true, encoding: 'utf8' })
    .filter((path) => path.endsWith('.ts'))
    .map((path) => `${directory}/${path.split(sep).join('/')}`)
    .sort();
}

// Gives one key per site that breaks the domain surface rule, in the order of
// the source. A key is "<file> <subject> <kind>", for example
// "src/domain/user/user.ts User.passwordMatches(typed) parameter".
export function surfaceSitesOf(files: readonly string[]): string[] {
  return modulesOf(files).flatMap((module) => module.sites());
}

// Gives the name of each exported class of the files that AGGREGATE_ROOTS
// lists, in sorted order.
export function aggregateRootsIn(files: readonly string[]): string[] {
  return modulesOf(files)
    .flatMap((module) => module.classNames())
    .filter((name) => AGGREGATE_ROOTS.includes(name))
    .sort();
}

// One ModuleSurface per file, all of them read by one program.
function modulesOf(files: readonly string[]): ModuleSurface[] {
  const program = ts.createProgram(
    files.map((file) => resolve(ROOT, file)),
    COMPILER_OPTIONS,
  );
  const checker = program.getTypeChecker();
  return files.map((file) => {
    const source = program.getSourceFile(resolve(ROOT, file));
    if (source === undefined) {
      throw new Error(`The domain surface gate cannot read ${file}.`);
    }
    return new ModuleSurface(file, source, checker);
  });
}

// Compares the sites of the code with the baseline, one entry per site. An
// unlisted site is a new break. A stale entry names a site that the code no
// longer has.
export function baselineDrift(
  sites: readonly string[],
  baseline: readonly string[],
): { unlisted: string[]; stale: string[] } {
  return { unlisted: without(sites, baseline), stale: without(baseline, sites) };
}

// Removes each item of `removed` once from `items`.
function without(items: readonly string[], removed: readonly string[]): string[] {
  const left = [...removed];
  return items.filter((item) => {
    const index = left.indexOf(item);
    if (index === -1) {
      return true;
    }
    left.splice(index, 1);
    return false;
  });
}

// The sites of the exported declarations of one module.
class ModuleSurface {
  private readonly found: string[] = [];

  constructor(
    private readonly file: string,
    private readonly source: ts.SourceFile,
    private readonly checker: ts.TypeChecker,
  ) {}

  // Each top-level class declaration and each class expression that a
  // top-level const names counts, exported or not: a class that its module
  // does not export can still reach another module through an exported base
  // class. A class nested in a function or a namespace is not read. An
  // interface counts only when its module exports it, because an interface
  // that stays inside its module names a record and is no part of the surface.
  sites(): string[] {
    for (const declaration of this.checkedStatements()) {
      this.checkDeclaration(declaration);
    }
    return this.found;
  }

  // The names of the exported classes of the module.
  classNames(): string[] {
    return this.exportedStatements()
      .filter((node) => ts.isClassDeclaration(node))
      .map((node) => node.name?.text ?? 'default');
  }

  // The exported declarations, in the order of the source.
  private exportedStatements(): ts.Node[] {
    const exported = this.exportedDeclarations();
    return this.declarations().filter((declaration) => exported.has(declaration));
  }

  // The exported declarations and the classes that the module keeps to itself,
  // in the order of the source.
  private checkedStatements(): ts.Node[] {
    const exported = this.exportedDeclarations();
    return this.declarations().filter(
      (declaration) =>
        exported.has(declaration) ||
        ts.isClassDeclaration(declaration) ||
        classExpressionOf(declaration),
    );
  }

  private declarations(): ts.Node[] {
    return this.source.statements.flatMap((statement): readonly ts.Node[] =>
      ts.isVariableStatement(statement) ? statement.declarationList.declarations : [statement],
    );
  }

  // An `export` keyword, an `export { name }` list and a default export all
  // export a declaration. A re-export of another module names no declaration
  // of this file.
  private exportedDeclarations(): Set<ts.Node> {
    const module = this.checker.getSymbolAtLocation(this.source);
    if (module === undefined) {
      return new Set();
    }
    return new Set(
      this.checker
        .getExportsOfModule(module)
        .map((symbol) =>
          symbol.flags & ts.SymbolFlags.Alias ? this.checker.getAliasedSymbol(symbol) : symbol,
        )
        .flatMap((symbol) => symbol.declarations ?? [])
        .filter((declaration) => declaration.getSourceFile() === this.source),
    );
  }

  private checkDeclaration(node: ts.Node): void {
    const expression = classExpressionOf(node);
    if (ts.isClassDeclaration(node)) {
      this.checkClass(node, node.name?.text ?? 'default');
    } else if (expression !== undefined) {
      this.checkClass(expression, this.text((node as ts.VariableDeclaration).name));
    } else if (ts.isInterfaceDeclaration(node)) {
      this.checkInterface(node);
    } else if (ts.isTypeAliasDeclaration(node)) {
      this.checkTypeAlias(node);
    } else if (ts.isFunctionDeclaration(node)) {
      this.checkSignature(node.name?.text ?? 'default', node);
    } else if (ts.isVariableDeclaration(node) && this.namesPrimitive(this.typeOf(node))) {
      this.report(this.text(node.name), 'constant');
    }
  }

  private checkClass(node: ts.ClassLikeDeclaration, owner: string): void {
    const valueObject = node.members.some(
      (member) => ts.isMethodDeclaration(member) && DELIVERY_OPERATIONS.has(this.text(member.name)),
    );
    // A class without a constructor declaration has a public one.
    if (
      AGGREGATE_ROOTS.includes(owner) &&
      !node.members.some((member) => ts.isConstructorDeclaration(member) && isPrivate(member))
    ) {
      this.report(`${owner}.constructor`, 'public-constructor');
    }
    for (const member of node.members) {
      if (ts.isConstructorDeclaration(member)) {
        this.checkConstructor(owner, member);
      } else if (isPrivate(member)) {
        continue;
      } else if (ts.isPropertyDeclaration(member)) {
        this.report(`${owner}.${this.text(member.name)}`, 'field');
      } else if (ts.isGetAccessorDeclaration(member)) {
        this.report(`${owner}.${this.text(member.name)}`, 'get-accessor');
      } else if (ts.isSetAccessorDeclaration(member)) {
        this.report(`${owner}.${this.text(member.name)}`, 'set-accessor');
      } else if (ts.isMethodDeclaration(member)) {
        this.checkMethod(owner, member, valueObject);
      }
    }
  }

  // A parameter with a modifier other than private declares a public field,
  // also in a private constructor. The other parameters of a constructor that
  // is not private are a public signature.
  private checkConstructor(owner: string, node: ts.ConstructorDeclaration): void {
    for (const parameter of node.parameters) {
      if (isPublicParameterField(parameter, node)) {
        this.report(`${owner}.${this.text(parameter.name)}`, 'field');
      }
    }
    if (!isPrivate(node)) {
      const plainParameters = node.parameters.filter(
        (parameter) => !isPublicParameterField(parameter, node),
      );
      this.checkParameters(`${owner}.constructor`, plainParameters);
    }
  }

  private checkMethod(owner: string, node: ts.MethodDeclaration, valueObject: boolean): void {
    const name = this.text(node.name);
    if (GET_METHOD.test(name)) {
      this.report(`${owner}.${name}`, 'get-method');
    } else if (name === SNAPSHOT_METHOD) {
      this.report(`${owner}.${name}`, 'snapshot-method');
    } else if (DELIVERY_OPERATIONS.has(name)) {
      return;
    } else {
      // A return type that names a primitive is a site of its own.
      if (!this.namesPrimitive(this.returnTypeOf(node)) && this.returnsStoredPart(node)) {
        this.report(`${owner}.${name}`, 'field-read');
      }
      // The parameters of a raw value factory take the raw value. The return
      // type still counts.
      const factory = valueObject && this.isRawValueFactory(owner, node);
      this.checkSignature(`${owner}.${name}`, node, { parameters: !factory });
    }
  }

  // Tells if every return of a public method of an instance gives a stored
  // part of `this`, or a copy of one. The name does not matter. A method that
  // is static or has no body passes, and so does a method whose return type is
  // boolean, written or resolved by the checker: the rule lets a boolean pass.
  // A Promise of a boolean and a boolean that may be undefined do not pass.
  private returnsStoredPart(node: ts.MethodDeclaration): boolean {
    if (
      node.body === undefined ||
      (ts.getCombinedModifierFlags(node) & ts.ModifierFlags.Static) !== 0 ||
      this.returnTypeOf(node)?.kind === ts.SyntaxKind.BooleanKeyword
    ) {
      return false;
    }
    const returns = returnStatementsOf(node.body);
    return (
      returns.length > 0 &&
      returns.every(
        (statement) =>
          statement.expression !== undefined && this.isStoredPart(statement.expression),
      )
    );
  }

  // A field of `this`, a field of a field, or a copy of one of them.
  private isStoredPart(expression: ts.Expression): boolean {
    const node = unwrapped(expression);
    if (ts.isPropertyAccessExpression(node)) {
      return rootsInThis(node.expression);
    }
    if (ts.isArrayLiteralExpression(node)) {
      const [only] = node.elements;
      return (
        node.elements.length === 1 && ts.isSpreadElement(only) && this.isStoredPart(only.expression)
      );
    }
    if (ts.isObjectLiteralExpression(node)) {
      const [only] = node.properties;
      return (
        node.properties.length === 1 &&
        ts.isSpreadAssignment(only) &&
        this.isStoredPart(only.expression)
      );
    }
    if (ts.isNewExpression(node)) {
      return (
        COPY_CONSTRUCTORS.has(this.text(node.expression)) && this.copiesStoredPart(node.arguments)
      );
    }
    if (ts.isCallExpression(node)) {
      return (
        this.isSliceOfStoredPart(node) ||
        (COPY_FUNCTIONS.has(this.text(node.expression)) && this.copiesStoredPart(node.arguments))
      );
    }
    return false;
  }

  // `new Set(this.items)` and `structuredClone(this.value)` take one argument.
  private copiesStoredPart(args: readonly ts.Expression[] | undefined): boolean {
    return args?.length === 1 && this.isStoredPart(args[0]);
  }

  // `this.items.slice()` copies the items. A slice with bounds copies part of them.
  private isSliceOfStoredPart(call: ts.CallExpression): boolean {
    const callee = unwrapped(call.expression);
    return (
      ts.isPropertyAccessExpression(callee) &&
      callee.name.text === 'slice' &&
      this.isStoredPart(callee.expression)
    );
  }

  // The factory of a value object is static, returns its class or a Result of
  // it, and takes only raw values. A factory that also takes a domain value,
  // such as PlayerProgress.start(key, at), takes no raw value.
  private isRawValueFactory(owner: string, node: ts.MethodDeclaration): boolean {
    return (
      (ts.getCombinedModifierFlags(node) & ts.ModifierFlags.Static) !== 0 &&
      returnsClass(node.type, owner) &&
      node.parameters.every((parameter) => this.namesPrimitive(this.typeOf(parameter)))
    );
  }

  // Every member of an interface is public.
  private checkInterface(node: ts.InterfaceDeclaration): void {
    const owner = node.name.text;
    for (const member of node.members) {
      if (ts.isPropertySignature(member)) {
        this.report(`${owner}.${this.text(member.name)}`, 'field');
      } else if (ts.isMethodSignature(member)) {
        const name = this.text(member.name);
        if (GET_METHOD.test(name)) {
          this.report(`${owner}.${name}`, 'get-method');
        } else if (name === SNAPSHOT_METHOD) {
          this.report(`${owner}.${name}`, 'snapshot-method');
        } else if (!DELIVERY_OPERATIONS.has(name)) {
          this.checkSignature(`${owner}.${name}`, member);
        }
      }
    }
  }

  // A function type is a signature. Any other type is one site.
  private checkTypeAlias(node: ts.TypeAliasDeclaration): void {
    if (ts.isFunctionTypeNode(node.type)) {
      this.checkSignature(node.name.text, node.type);
    } else if (this.namesPrimitive(node.type)) {
      this.report(node.name.text, 'type');
    }
  }

  private checkSignature(subject: string, node: Signature, { parameters = true } = {}): void {
    if (parameters) {
      this.checkParameters(subject, node.parameters);
    }
    if (this.namesPrimitive(this.returnTypeOf(node))) {
      this.report(`${subject}()`, 'return');
    }
  }

  private checkParameters(subject: string, parameters: readonly ts.ParameterDeclaration[]): void {
    for (const parameter of parameters) {
      if (this.namesPrimitive(this.typeOf(parameter))) {
        this.report(`${subject}(${this.text(parameter.name)})`, 'parameter');
      }
    }
  }

  // The written type, or the type that the checker infers. A literal type
  // counts as its base type: `const NAME = 'ada'` exports a string.
  private typeOf(node: ts.ParameterDeclaration | ts.VariableDeclaration): ts.TypeNode | undefined {
    if (node.type !== undefined) {
      return node.type;
    }
    const type = this.checker.getBaseTypeOfLiteralType(this.checker.getTypeAtLocation(node.name));
    return this.checker.typeToTypeNode(type, undefined, ts.NodeBuilderFlags.NoTruncation);
  }

  private returnTypeOf(node: Signature): ts.TypeNode | undefined {
    if (node.type !== undefined) {
      return node.type;
    }
    const signature = this.checker.getSignatureFromDeclaration(node);
    if (signature === undefined) {
      return undefined;
    }
    const type = this.checker.getBaseTypeOfLiteralType(signature.getReturnType());
    return this.checker.typeToTypeNode(type, undefined, ts.NodeBuilderFlags.NoTruncation);
  }

  // Tells if a type names string, number or Date anywhere: in a union, an
  // array, a type argument or a function type. A literal type such as
  // 'invalid-password' and the boolean pass.
  private namesPrimitive(node: ts.Node | undefined): boolean {
    if (node === undefined) {
      return false;
    }
    if (node.kind === ts.SyntaxKind.StringKeyword || node.kind === ts.SyntaxKind.NumberKeyword) {
      return true;
    }
    if (
      ts.isTypeReferenceNode(node) &&
      ts.isIdentifier(node.typeName) &&
      ts.idText(node.typeName) === 'Date'
    ) {
      return true;
    }
    return ts.forEachChild(node, (child) => this.namesPrimitive(child) || undefined) ?? false;
  }

  // The source text of a name, without white space.
  private text(node: ts.Node): string {
    return node.getText(this.source).replace(/\s+/g, '');
  }

  private report(subject: string, kind: string): void {
    this.found.push(`${this.file} ${subject} ${kind}`);
  }
}

// Tells if a written return type is the class, such as Score or Range<T>, or
// a Result of the class, such as Result<Password, PasswordProblem>.
function returnsClass(type: ts.TypeNode | undefined, owner: string): boolean {
  if (type === undefined || !ts.isTypeReferenceNode(type) || !ts.isIdentifier(type.typeName)) {
    return false;
  }
  const name = ts.idText(type.typeName);
  return name === owner || (name === 'Result' && returnsClass(type.typeArguments?.[0], owner));
}

// The class expression that a variable declaration holds, such as
// `const Shelf = class { ... }`.
function classExpressionOf(node: ts.Node): ts.ClassExpression | undefined {
  return ts.isVariableDeclaration(node) &&
    node.initializer !== undefined &&
    ts.isClassExpression(node.initializer)
    ? node.initializer
    : undefined;
}

// Removes the parentheses, the casts and the non-null marks around an expression.
function unwrapped(expression: ts.Expression): ts.Expression {
  let node = expression;
  while (
    ts.isParenthesizedExpression(node) ||
    ts.isAsExpression(node) ||
    ts.isSatisfiesExpression(node) ||
    ts.isNonNullExpression(node) ||
    ts.isTypeAssertionExpression(node)
  ) {
    node = node.expression;
  }
  return node;
}

// Tells if a chain of property reads starts at `this`: `this`, `this.key`.
function rootsInThis(expression: ts.Expression): boolean {
  const node = unwrapped(expression);
  return (
    node.kind === ts.SyntaxKind.ThisKeyword ||
    (ts.isPropertyAccessExpression(node) && rootsInThis(node.expression))
  );
}

// The return statements of a body. A nested function has returns of its own.
function returnStatementsOf(body: ts.Node): ts.ReturnStatement[] {
  if (ts.isReturnStatement(body)) {
    return [body];
  }
  if (ts.isFunctionLike(body) || ts.isClassLike(body)) {
    return [];
  }
  const found: ts.ReturnStatement[] = [];
  ts.forEachChild(body, (child) => {
    found.push(...returnStatementsOf(child));
  });
  return found;
}

function isPrivate(node: ts.Declaration): boolean {
  const name = (node as ts.NamedDeclaration).name;
  return (
    (ts.getCombinedModifierFlags(node) & ts.ModifierFlags.Private) !== 0 ||
    (name !== undefined && ts.isPrivateIdentifier(name))
  );
}

function isPublicParameterField(
  parameter: ts.ParameterDeclaration,
  constructor: ts.ConstructorDeclaration,
): boolean {
  return ts.isParameterPropertyDeclaration(parameter, constructor) && !isPrivate(parameter);
}
