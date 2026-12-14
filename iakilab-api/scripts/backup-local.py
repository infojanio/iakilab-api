#!/usr/bin/env python3
"""Export, verify and restore the IAkiLab database and document volume."""
import argparse
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import re
import shutil
import signal
import stat
import subprocess
import sys
import tarfile
import tempfile

FORMAT = 1
DUMP = "database.dump"
MANIFEST = "manifest.json"
BLOCK = 1024 * 1024
REFERENCES = (
    ("ReportFile", 'id::text', '"storageKey"', "sha256", '"byteLength"::text', "TRUE"),
    ("OfficialOrderPdf", '"orderId"::text || \'/\' || version', '"storageKey"', "sha256", '"byteLength"::text', "TRUE"),
    ("DocumentArchive", 'id::text', '"storageKey"', "sha256", '"byteLength"::text', "TRUE"),
    ("FieldDeviceEvent", 'id::text', "evidence->>'storageKey'", "evidence->>'sha256'",
     "evidence->>'byteLength'", "evidence IS NOT NULL AND evidence <> 'null'::jsonb"),
)


class BackupError(Exception):
    pass


def run(arguments, label, env=None, capture=False):
    if not shutil.which(arguments[0]):
        raise BackupError("Dependência ausente: " + arguments[0])
    result = subprocess.run(arguments, env=env, stdin=subprocess.DEVNULL,
                            stdout=subprocess.PIPE if capture else subprocess.DEVNULL,
                            stderr=subprocess.DEVNULL, check=False)
    if result.returncode:
        raise BackupError(label + " falhou (código " + str(result.returncode) + ").")
    return result.stdout.decode().strip() if capture else None


def query(sql, env=None):
    return run(["psql", "-X", "-w", "-At", "-v", "ON_ERROR_STOP=1", "-c", sql],
               "Consulta PostgreSQL", env, capture=True)


def server_major(env=None):
    return int(query("SHOW server_version_num", env)) // 10000


def client_major(program):
    output = run([program, "--version"], program, capture=True)
    match = re.search(r"PostgreSQL\)\s+(\d+)", output)
    if not match:
        raise BackupError("Versão do cliente PostgreSQL não reconhecida.")
    return int(match[1])


def digest(path):
    value = hashlib.sha256()
    with path.open("rb") as source:
        while chunk := source.read(BLOCK):
            value.update(chunk)
    return {"size": path.stat().st_size, "sha256": value.hexdigest()}


def safe_name(name):
    path = PurePosixPath(name)
    if (not path.parts or path.is_absolute() or ".." in path.parts or
            path.as_posix() != name or any(ord(character) < 32 for character in name) or "\\" in name):
        raise BackupError("Caminho inválido no pacote ou no volume.")
    return path


def tree(root):
    for path in sorted(root.iterdir()):
        mode = path.lstat().st_mode
        if stat.S_ISDIR(mode):
            yield path, True
            yield from tree(path)
        elif stat.S_ISREG(mode):
            yield path, False
        else:
            raise BackupError("O volume contém link ou tipo de arquivo incompatível.")


def copy_volume(source, destination):
    if source.is_symlink() or not source.is_dir():
        raise BackupError("A origem deve ser um diretório de volume real.")
    destination.mkdir(mode=0o700)
    for path, directory in tree(source):
        relative = safe_name(path.relative_to(source).as_posix())
        target = destination / relative
        if directory:
            target.mkdir(mode=0o700)
        else:
            with path.open("rb") as original, target.open("xb") as copied:
                shutil.copyfileobj(original, copied, BLOCK)


def inventory(root):
    files, directories = {}, []
    for path, directory in tree(root):
        name = safe_name(path.relative_to(root).as_posix()).as_posix()
        if name == MANIFEST:
            continue
        if directory:
            directories.append(name)
        else:
            files[name] = digest(path)
    return files, directories


def check_references(files, env=None, report=lambda code: None):
    checked = 0
    for table, identifier, key, sha, length, predicate in REFERENCES:
        if query(f"""SELECT to_regclass('public."{table}"') IS NOT NULL""", env) != "t":
            if table == "ReportFile":
                raise BackupError("O schema de laudos não está disponível no PostgreSQL.")
            continue
        rows = query(f'''SELECT json_build_array({identifier}, {key}, {sha}, {length})::text
                        FROM public."{table}" WHERE {predicate}''', env)
        for row in rows.splitlines():
            record_id, storage_key, expected_sha, expected_size = json.loads(row)
            checked += 1
            actual = files.get("volume/" + storage_key) if isinstance(storage_key, str) else None
            if actual is None:
                report("PDF_MISSING")
                raise BackupError(f"Arquivo ausente. Registro {table} {record_id}.")
            if actual["sha256"] != expected_sha:
                report("HASH_MISMATCH")
                raise BackupError("Hash do arquivo referenciado inválido.")
            if str(actual["size"]) != expected_size:
                report("SIZE_MISMATCH")
                raise BackupError("Tamanho do arquivo referenciado inválido.")
    return checked


def extract(source, root, volume_only=False):
    seen = set()
    with tarfile.open(fileobj=source, mode="r|") as archive:
        for member in archive:
            relative = safe_name(member.name)
            top = relative.parts[0]
            allowed = ("pdfs",) if volume_only else ("volume", DUMP, MANIFEST)
            if top not in allowed or (top in (DUMP, MANIFEST) and (len(relative.parts) != 1 or not member.isfile())):
                raise BackupError("Estrutura inesperada no pacote.")
            if member.name in seen or not (member.isdir() or member.isfile()) or member.issparse():
                raise BackupError("Entrada duplicada ou tipo de arquivo incompatível no pacote.")
            seen.add(member.name)
            target = root / relative
            if member.isdir():
                target.mkdir(mode=0o700, parents=True, exist_ok=True)
            else:
                if top in ("volume", "pdfs") and len(relative.parts) == 1:
                    raise BackupError("Raiz de volume inválida.")
                if member.size > shutil.disk_usage(root).free:
                    raise BackupError("Espaço insuficiente para extrair o pacote.")
                target.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
                with target.open("xb") as output:
                    shutil.copyfileobj(archive.extractfile(member), output, BLOCK)


def age_process(arguments, **kwargs):
    if not shutil.which("age"):
        raise BackupError("Dependência ausente: age")
    return subprocess.Popen(["age", *arguments], stderr=subprocess.DEVNULL, **kwargs)


def encrypt(root, output, recipients):
    with output.open("xb") as encrypted, age_process(["-R", str(recipients)],
                                                    stdin=subprocess.PIPE, stdout=encrypted) as age:
        try:
            with tarfile.open(fileobj=age.stdin, mode="w|") as archive:
                for name in (MANIFEST, DUMP, "volume"):
                    archive.add(root / name, arcname=name)
            age.stdin.close()
            if age.wait():
                raise BackupError("Criptografia do pacote falhou.")
            encrypted.flush()
            os.fsync(encrypted.fileno())
        except BaseException:
            age.kill()
            raise


def decrypt(package, identity, root):
    with package.open("rb") as encrypted, age_process(["-d", "-i", str(identity)],
                                                     stdin=encrypted, stdout=subprocess.PIPE) as age:
        try:
            extract(age.stdout, root)
            # Consuma o fluxo até o fim para que age autentique todos os blocos.
            while age.stdout.read(BLOCK):
                pass
            if age.wait():
                raise BackupError("Pacote inválido ou identidade de recuperação incorreta.")
        except (tarfile.ReadError, EOFError):
            age.kill()
            raise BackupError("Pacote corrompido ou identidade de recuperação incorreta.") from None
        except BaseException:
            age.kill()
            raise


def verify_package(args, root):
    decrypt(args.package, args.identity, root)
    if not (root / MANIFEST).is_file() or not (root / DUMP).is_file() or not (root / "volume").is_dir():
        raise BackupError("Pacote incompleto.")
    if (root / MANIFEST).stat().st_size > 64 * BLOCK:
        raise BackupError("Manifesto excede o tamanho suportado.")
    manifest = json.loads((root / MANIFEST).read_text())
    if (not isinstance(manifest, dict) or type(manifest.get("format")) is not int or manifest["format"] != FORMAT or
            type(manifest.get("postgres_major")) is not int or manifest["postgres_major"] < 10 or
            not isinstance(manifest.get("environment"), str) or
            not isinstance(manifest.get("deployed_commit"), str) or
            not re.fullmatch(r"[a-f0-9]{40}", manifest["deployed_commit"]) or
            not isinstance(manifest.get("created_utc"), str)):
        raise BackupError("Manifesto incompatível.")
    stamp = datetime.fromisoformat(manifest["created_utc"])
    if stamp.utcoffset() != timezone.utc.utcoffset(stamp):
        raise BackupError("Data do manifesto sem referência UTC.")
    files, directories = inventory(root)
    if files != manifest.get("files") or directories != manifest.get("directories"):
        raise BackupError("Inventário do pacote não corresponde ao manifesto.")
    run(["pg_restore", "--list", str(root / DUMP)], "Leitura do catálogo do dump")
    return manifest


def create(args):
    def report(code):
        if args.diagnostics:
            print(code, flush=True)

    report("PRECHECK")
    if not re.fullmatch(r"[a-f0-9]{40}", args.commit) or not re.fullmatch(r"[a-zA-Z0-9_-]{1,48}", args.environment):
        raise BackupError("Informe hash completo do commit e um identificador simples de ambiente.")
    if args.output.suffix != ".age" or args.output.exists() or args.output.is_symlink():
        raise BackupError("Use um caminho novo com extensão .age.")
    if args.volume and args.output.resolve().is_relative_to(args.volume.resolve()):
        raise BackupError("O destino do pacote deve ficar fora do volume original.")
    with tempfile.TemporaryDirectory(prefix=".iakilab-export-", dir=args.output.parent) as temp:
        root = Path(temp)
        staging = root / "capture"
        staging.mkdir()
        for program, code in (("psql", "PSQL_MISSING"), ("pg_dump", "PG_DUMP_MISSING"),
                              ("pg_restore", "PG_RESTORE_MISSING"), ("age", "AGE_MISSING")):
            if not shutil.which(program):
                report(code)
                raise BackupError("Dependência ausente: " + program)
        major = server_major()
        if client_major("pg_dump") < major:
            raise BackupError("pg_dump mais antigo que o servidor.")
        stamp = datetime.now(timezone.utc).isoformat(timespec="seconds")
        report("FULL_DUMP")
        run(["pg_dump", "-w", "--format=custom", "--file", str(staging / DUMP)], "Dump PostgreSQL")
        report("DUMP_CATALOG")
        run(["pg_restore", "--list", str(staging / DUMP)], "Leitura do catálogo do dump")
        report("VOLUME_COPY")
        if args.volume:
            copy_volume(args.volume, staging / "volume")
        else:
            with args.volume_tar.open("rb") as source:
                extract(source, staging, volume_only=True)
            (staging / "pdfs").rename(staging / "volume")
        report("INVENTORY")
        files, directories = inventory(staging)
        report("REFERENCES")
        checked = check_references(files, report=report)
        report("MANIFEST")
        manifest = {
            "format": FORMAT, "environment": args.environment, "created_utc": stamp,
            "deployed_commit": args.commit, "postgres_major": major,
            "files": files, "directories": directories,
            "settings_from_vault": ["DATABASE_URL", "JWT_SECRET", "WEB_ORIGINS", "PUBLIC_REPORT_ORIGIN",
                                    "A1_MANAGEMENT_KEY", "A1_SECRET_FILES_JSON", "A1_LABORATORIES_JSON",
                                    "STORAGE_ROOT", "APP_ENV", "COOKIE_SECURE"],
        }
        (staging / MANIFEST).write_text(json.dumps(manifest, indent=2) + "\n")
        encrypted = root / "package.age"
        report("ENCRYPTION")
        encrypt(staging, encrypted, args.recipients)
        report("PUBLISH")
        os.link(encrypted, args.output)
        parent_fd = os.open(args.output.parent, os.O_RDONLY | os.O_DIRECTORY)
        try:
            os.fsync(parent_fd)
        finally:
            os.close(parent_fd)
    print(f"Pacote criptografado criado. {checked} referências verificadas.")


def verify(args):
    with tempfile.TemporaryDirectory(prefix="iakilab-verify-") as temp:
        manifest = verify_package(args, Path(temp))
    print(f"Pacote íntegro. Formato {FORMAT}, PostgreSQL {manifest['postgres_major']}, "
          f"commit {manifest['deployed_commit']}, data UTC {manifest['created_utc']}.")


EMPTY_DATABASE = """
SELECT NOT EXISTS (
 SELECT 1 FROM pg_namespace WHERE nspname !~ '^pg_' AND nspname NOT IN ('information_schema', 'public')
) AND NOT EXISTS (
 SELECT 1 FROM pg_depend WHERE refclassid = 'pg_namespace'::regclass AND refobjid = 'public'::regnamespace
) AND NOT EXISTS (
 SELECT 1 FROM pg_extension WHERE extname <> 'plpgsql'
) AND NOT EXISTS (
 SELECT 1 FROM pg_largeobject_metadata
) AND NOT EXISTS (
 SELECT 1 FROM pg_event_trigger UNION ALL
 SELECT 1 FROM pg_publication UNION ALL
 SELECT 1 FROM pg_stat_subscription UNION ALL
 SELECT 1 FROM pg_foreign_server
) AND NOT EXISTS (
 SELECT 1 FROM pg_stat_activity WHERE datname = current_database() AND pid <> pg_backend_pid()
);
"""


def restore(args):
    if not args.isolated or not 1 <= args.port <= 65535 or not re.fullmatch(r"[a-zA-Z0-9_]{1,63}", args.database):
        raise BackupError("Informe destino PostgreSQL local, porta, banco e --isolated.")
    if args.database in ("postgres", "template0", "template1"):
        raise BackupError("Use um banco dedicado para a restauração.")
    volume = args.volume.absolute()
    if volume.exists() or volume.is_symlink():
        raise BackupError("O caminho do volume de destino já existe. Informe um volume novo.")
    env = {key: value for key, value in os.environ.items()
           if not key.startswith("PG") or key in {"PGPASSFILE", "PGPASSWORD"}}
    env.update(PGHOST="127.0.0.1", PGPORT=str(args.port), PGDATABASE=args.database,
               PGUSER=args.user, PGCONNECT_TIMEOUT="8")
    with tempfile.TemporaryDirectory(prefix=".iakilab-restore-", dir=volume.parent) as temp:
        root = Path(temp)
        manifest = verify_package(args, root)
        major = server_major(env)
        if major < manifest["postgres_major"] or client_major("pg_restore") < manifest["postgres_major"]:
            raise BackupError("Servidor ou pg_restore mais antigo que o PostgreSQL de origem.")
        if query(EMPTY_DATABASE, env) != "t":
            raise BackupError("O banco de destino contém objetos ou outra sessão ativa.")
        # Reserve the path before restoring to prevent accidental replacement of a competing volume.
        volume.mkdir(mode=0o700)
        published = False
        try:
            print("Pacote verificado. Iniciando restauração transacional do PostgreSQL.", flush=True)
            run(["pg_restore", "-w", "--single-transaction", "--exit-on-error", "--no-owner", "--no-privileges",
                 "--dbname", args.database, str(root / DUMP)], "Restauração PostgreSQL", env)
            print("Dump aplicado. Conferindo vínculos antes de publicar o volume.", flush=True)
            checked = check_references(manifest["files"], env)
            (root / "volume").rename(volume)
            published = True
            print(f"Restauração concluída. {checked} referências verificadas. Commit {manifest['deployed_commit']}.")
        except BaseException:
            print("Restauração interrompida. Confira a última etapa exibida e recomece em banco vazio e volume novo.",
                  file=sys.stderr)
            raise
        finally:
            if not published:
                volume.rmdir()


def main():
    os.umask(0o077)
    signal.signal(signal.SIGTERM, lambda *_: interrupt())
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(required=True)
    export = commands.add_parser("create")
    source = export.add_mutually_exclusive_group(required=True)
    source.add_argument("--volume", type=Path)
    source.add_argument("--volume-tar", type=Path, help="Tar com raiz pdfs, coletado na mesma janela do dump.")
    export.add_argument("--environment", required=True)
    export.add_argument("--commit", required=True)
    export.add_argument("--recipients", type=Path, required=True)
    export.add_argument("--output", type=Path, required=True)
    export.add_argument("--writes-paused", required=True, action="store_true")
    export.add_argument("--diagnostics", action="store_true", help="Emitir códigos de etapa na saída padrão.")
    export.set_defaults(execute=create)
    for name, execute in (("verify", verify), ("restore", restore)):
        command = commands.add_parser(name)
        command.add_argument("--package", type=Path, required=True)
        command.add_argument("--identity", type=Path, required=True)
        command.set_defaults(execute=execute)
        if name == "restore":
            command.add_argument("--volume", type=Path, required=True)
            command.add_argument("--database", required=True)
            command.add_argument("--port", required=True, type=int)
            command.add_argument("--user", required=True)
            command.add_argument("--isolated", required=True, action="store_true")
    args = parser.parse_args()
    try:
        args.execute(args)
    except BackupError as error:
        if not getattr(args, "diagnostics", False):
            print(str(error), file=sys.stderr)
        return 1
    except (OSError, ValueError, EOFError, tarfile.TarError, KeyboardInterrupt):
        print("Operação interrompida ou inválida. Confira arquivos, permissões e espaço livre.", file=sys.stderr)
        return 1
    return 0


def interrupt():
    raise KeyboardInterrupt


if __name__ == "__main__":
    sys.exit(main())
