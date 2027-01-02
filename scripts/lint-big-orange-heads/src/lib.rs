mod assets;
mod docs;
mod git;

use std::process::ExitCode;

type Result<T> = std::result::Result<T, Box<dyn std::error::Error>>;

pub struct Check {
    name: &'static str,
    run: fn(bool) -> Result<usize>,
}

pub const DOCS: Check = Check {
    name: "lint-docs",
    run: docs::check,
};
pub const ASSETS: Check = Check {
    name: "lint-assets",
    run: assets::check,
};

pub fn run(command: &str, checks: &[Check]) -> ExitCode {
    let staged = match std::env::args().skip(1).collect::<Vec<_>>().as_slice() {
        [] => false,
        [flag] if flag == "--staged" => true,
        _ => {
            eprintln!("Usage: {command} [--staged]");
            return ExitCode::FAILURE;
        }
    };

    let mut status = ExitCode::SUCCESS;
    for check in checks {
        match (check.run)(staged) {
            Ok(0) => continue,
            Ok(count) => eprintln!("{}: {count} violation(s).", check.name),
            Err(error) => eprintln!("{}: {error}", check.name),
        }
        status = ExitCode::FAILURE;
    }
    status
}
