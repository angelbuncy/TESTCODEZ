package app;

import java.util.Objects;

import io.javalin.Javalin;

public class Main {

    // --- 1. Main Server Logic (using Javalin) ---

    public static void main(String[] args) {
        // Start the Java web server on port 7070
        // --- THIS IS THE NEW, CORRECT CODE FOR JAVALIN 5+ ---
Javalin app = Javalin.create(config -> {
    // This allows your frontend (on a different port) to call the backend
    config.plugins.enableCors(cors -> {
        cors.add(corsConfig -> {
            corsConfig.anyHost(); // Allows requests from any origin
        });
    });
}).start(7070);

        System.out.println("Java server started on http://localhost:7070");

        // Define an API endpoint. The frontend will POST to this URL.
        app.post("/simulate", ctx -> {
            try {
                // 1. Get the JSON data sent by the JavaScript
                SimulationRequest req = ctx.bodyAsClass(SimulationRequest.class);

                // 2. Run the simulation logic
                String result = runSimulation(req.sim_type, req.n1, req.n2);

                // 3. Send the result string back to the frontend
                ctx.result(result);
            } catch (Exception e) {
                // Send an error message back if something goes wrong
                ctx.status(400).result(e.getMessage());
            }
        });
    }

    /**
     * This class is a "Plain Old Java Object" (POJO)
     * Javalin uses it to automatically convert the incoming JSON
     * into a Java object.
     */
    public static class SimulationRequest {
        public String sim_type;
        public int n1;
        public int n2;
    }


    // --- 2. Simulation and Validation Logic (Ported from C) ---

    /**
     * Main driver function that validates inputs and calls the correct simulation.
     */
    public static String runSimulation(String simType, int n1, int n2) {
        int bits, min, max;
        boolean isSigned;
        String type;

        switch (Objects.requireNonNull(simType)) {
            case "booth_4":
                bits = 4; min = -8; max = 7; isSigned = true; type = "booth";
                break;
            case "array_4":
                bits = 4; min = 0; max = 15; isSigned = false; type = "array";
                break;
            case "booth_8":
                bits = 8; min = -128; max = 127; isSigned = true; type = "booth";
                break;
            case "array_8":
                bits = 8; min = 0; max = 255; isSigned = false; type = "array";
                break;
            default:
                return "Error: Unknown simulation type.";
        }

        // Validate input range
        if (n1 < min || n1 > max || n2 < min || n2 > max) {
            String rangeType = isSigned ? "signed" : "unsigned";
            return String.format("Error: Input out of %d-bit %s range [%d, %d].", bits, rangeType, min, max);
        }

        // Run the correct simulation
        if (type.equals("booth")) {
            return boothMultiplier(n1, n2, bits);
        } else {
            return arrayMultiplier(n1, n2, bits);
        }
    }

    /**
     * Utility to print a number as a two's complement binary string.
     */
    private static String printBinary(long n, int bits) {
        String binary = Long.toBinaryString(n);
        if (binary.length() >= bits) {
            // Get the last 'bits' characters (handles two's complement)
            return binary.substring(binary.length() - bits);
        } else {
            // Pad with zeros for positive numbers
            return String.format("%" + bits + "s", binary).replace(' ', '0');
        }
    }

    /**
     * Booth's Algorithm (Java implementation)
     */
    private static String boothMultiplier(int m, int q, int bits) {
        // Use StringBuilder for efficient string building
        StringBuilder output = new StringBuilder();

        long accumulator = 0;
        int qMinus1 = 0;

        output.append(String.format("--- Booth's Algorithm Simulation (%d-bit) ---\n", bits));
        output.append(String.format("M (Multiplicand) = %d = %s\n", m, printBinary(m, bits)));
        output.append(String.format("Q (Multiplier)   = %d = %s\n\n", q, printBinary(q, bits)));

        output.append("Cycle | Accumulator (A) | Multiplier (Q)  | Q-1 | Operation\n");
        output.append("------|-----------------|-----------------|-----|----------------\n");

        // Initial state
        output.append(String.format("  0   | %s | %s |  %d  | Initialization\n",
                printBinary(accumulator, bits), printBinary(q, bits), qMinus1));

        for (int i = 0; i < bits; i++) {
            String operationStr = "No op";
            int qLsb = q & 1;

            if (qLsb == 1 && qMinus1 == 0) {
                accumulator -= m;
                operationStr = "A = A - M";
            } else if (qLsb == 0 && qMinus1 == 1) {
                accumulator += m;
                operationStr = "A = A + M";
            }

            qMinus1 = q & 1;
            // Logical right shift for q, bringing in LSB of A
            q = (q >>> 1) | ((int)(accumulator & 1) << (bits - 1));
            // Arithmetic right shift for A (preserves sign)
            accumulator = accumulator >> 1;

            output.append(String.format("  %-4d| %s | %s |  %d  | %-9s -> Shift\n",
                    i + 1, printBinary(accumulator, bits), printBinary(q, bits), qMinus1, operationStr));
        }

        // Mask q to get correct lower bits for final result
        long finalResult = (accumulator << bits) | (q & ((1L << bits) - 1));

        output.append("------|-----------------|-----------------|-----|----------------\n");
        output.append(String.format("Final Result (A, Q) = %s %s\n", printBinary(accumulator, bits), printBinary(q, bits)));
        output.append(String.format("Decimal Result = %d\n", finalResult));
        output.append(String.format("Total Cycles: %d", bits));

        return output.toString();
    }

    /**
     * Array Multiplier (Java implementation)
     */
    private static String arrayMultiplier(int multiplicand, int multiplier, int bits) {
        StringBuilder output = new StringBuilder();
        
        output.append(String.format("--- Array Multiplier Simulation (%d-bit) ---\n", bits));
        output.append(String.format("Multiplicand = %d = %s\n", multiplicand, printBinary(multiplicand, bits)));
        output.append(String.format("Multiplier   = %d = %s\n\n", multiplier, printBinary(multiplier, bits)));

        output.append("Step 1: Generating Partial Products (using AND gates)\n");

        long result = 0;
        for (int i = 0; i < bits; i++) {
            long pp = 0;
            if (((multiplier >> i) & 1) == 1) {
                pp = (long)multiplicand << i;
            }
            result += pp;
            output.append(String.format("Partial Product %d: %s\n", i, printBinary(pp, bits * 2)));
        }

        output.append("\nStep 2: Summing Partial Products (using Adders)\n");
        
        output.append(String.format("\nFinal Result = %s\n", printBinary(result, bits * 2)));
        output.append(String.format("Decimal Result = %d\n", result));
        
        output.append("\n--- Hardware Requirement Estimation ---\n");
        output.append(String.format("AND Gates: %d * %d = %d\n", bits, bits, bits * bits));
        output.append(String.format("Half Adders: %d\n", bits));
        output.append(String.format("Full Adders: %d * (%d - 2) = %d\n", bits, bits, bits * (bits - 2)));
        output.append("Execution Cycles: 1 (combinational logic)");

        return output.toString();
    }
}