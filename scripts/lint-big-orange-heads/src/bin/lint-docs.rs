use lint_big_orange_heads::{DOCS, run};

fn main() -> std::process::ExitCode {
    run(env!("CARGO_BIN_NAME"), &[DOCS])
}
