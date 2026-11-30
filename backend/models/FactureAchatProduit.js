const { DataTypes } = require("sequelize");
const sequelize = require("../config/db");

const FactureAchatProduit = sequelize.define(
  "FactureAchatProduit",
  {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    quantite: {
      type: DataTypes.DECIMAL(14, 6),
      allowNull: false,
      defaultValue: 1,
      validate: {
        min: {
          args: [0.000001],
          msg: "La quantité doit être supérieure à 0",
        },
      },
    },
    prix_unitaire: {
      type: DataTypes.DECIMAL(14, 6),
      allowNull: false,
      validate: {
        min: {
          args: [0],
          msg: "Le prix unitaire ne peut pas être négatif",
        },
      },
    },
    remise_ligne: {
      type: DataTypes.DECIMAL(10, 2),
      defaultValue: 0,
      validate: {
        min: {
          args: [0],
          msg: "La remise par ligne ne peut pas être négative",
        },
      },
    },
    total_ligne: {
      type: DataTypes.DECIMAL(14, 6),
      allowNull: false,
      validate: {
        min: {
          args: [0],
          msg: "Le total de la ligne ne peut pas être négatif",
        },
      },
    },

    // TVA per line (if different from invoice TVA)
    tva_ligne: {
      type: DataTypes.DECIMAL(5, 2),
      defaultValue: null,
      field: "tva_ligne",
      comment:
        "TVA spécifique pour cette ligne (si différente de la facture d'achat)",
    },

    // Foreign keys
    facture_achat_id: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      field: "facture_achat_id",
      references: {
        model: "factures_achat",
        key: "id",
      },
      onDelete: "CASCADE",
      onUpdate: "CASCADE",
    },
    produit_id: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      references: {
        model: "produits",
        key: "id",
      },
      onDelete: "CASCADE",
      onUpdate: "CASCADE",
    },
  },
  {
    tableName: "facture_achat_produits",
    timestamps: true,
    underscored: true,
  },
);

module.exports = FactureAchatProduit;
