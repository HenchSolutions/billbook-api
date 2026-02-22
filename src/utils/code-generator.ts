/**
 * Utility for generating short, memorable organization codes
 * Format: 6 uppercase alphanumeric characters (e.g., "ABC123", "XYZ789")
 */

export class CodeGenerator {
  private static readonly CHARACTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

  /**
   * Generate a short organization code (6 characters)
   * Example: "ABC123", "XYZ789"
   */
  static generateOrgCode(): string {
    let code = "";
    for (let i = 0; i < 6; i++) {
      code += this.CHARACTERS.charAt(Math.floor(Math.random() * this.CHARACTERS.length));
    }
    return code;
  }

  /**
   * Validate organization code format (6 uppercase alphanumeric)
   */
  static isValidOrgCode(code: string): boolean {
    return /^[A-Z0-9]{6}$/.test(code);
  }
}

export const codeGenerator = new CodeGenerator();
