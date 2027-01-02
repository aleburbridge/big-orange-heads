use lint_big_orange_heads::{ASSETS, run};

fn main() -> std::process::ExitCode {
    run(env!("CARGO_BIN_NAME"), &[ASSETS])
}
