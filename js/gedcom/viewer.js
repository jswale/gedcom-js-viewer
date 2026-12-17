/* Required : GedcomConst */
/* Required : GedcomLang */
/* Required : GedcomToolbox */
/* Required : GedcomPlugins */
var GedcomViewer = Class.create();
GedcomViewer.prototype = {

	// Constantes
	boxSpacerWidth : 20,
	boxSpacerHeight : 40,
	boxRadius : 12,
	boxBorderWidth : 1.5,
	boxMinWidth : 100,
	boxMinHeight : 20,

	sandBoxX : -500,
	sandBoxY : -500,

	margin : 10,
	textMargin : 10,
	textSpacing : 3,
	avatarSize : 32,
	buttonSize : 22,

	arrow : false,

	font : "system-ui, 'Segoe UI', sans-serif",

	linkColor : "#B4B0A6",

	// Variables privées
	/** @private * */
	familleParentDim : null,
	/** @private * */
	parentDim : null,
	/** @private * */
	childsDim : null,
	/** @private * */
	canvas : null,
	/** @private * */
	history : null,
	/** @private * */
	detail : null,
	/** @private * */
	content : null,
	/** @private * */
	r : null,
	/** @private * */
	root : null,
	/** @private * */
	textSandbox : null,

	/**
	 * Constructeur
	 *
	 * @param id
	 *          identifier de l'element HTML où effectuer le rendu
	 */
	initialize : function() {
		this.canvas = $(GedcomConst.id.CANVAS_ID);
		this.history = $(GedcomConst.id.HISTORY_ID);
		this.detail = $(GedcomConst.id.DETAIL_ID);
		this.content = $(GedcomConst.id.CONTENT_ID);
		this.history.hide();
		this.detail.hide();

		GedcomPlugins.setRequired("familles");
		GedcomPlugins.setRequired("familleParent");
		GedcomPlugins.setRequired("sexe");
	},

	/**
	 * Positionne le noeud racide de l'arbre à afficher.
	 *
	 * @param {Personne /
	 *          Famille} : racine de type 'Personne' ou 'Famille'.
	 */
	setRoot : function(root) {
		log.info();
		log.info("View::Définition de la racine");

		var newRoot = root;

		// Recherche de la famille à afficher
		if (GedcomConst.indicator.personne == root.type) {
			if (root.getValue("familles").length > 0) {
				newRoot = root.getValue("familles")[0];
			} else if (root.getValue("familleParent")) {
				newRoot = root.getValue("familleParent");
			} else {
				newRoot = { id : root.id, husb : root, childs : [] };
			}
			var entry = this.history.childElements().find(function(e) {
						return e.readAttribute("data-id") == root.id;
					});
			this.history.appendChild(entry
					|| new Element("div", { "data-id" : root.id }).update(this.createHtmlLink(root)));
			this.history.show();
		}

		// Mise à jour de la racine
		if (this.root && (this.root.id == newRoot.id)) {
			return;
		} else {
			this.root = newRoot;
			location.hash = this.root.id;
		}

		// Clean
		if (this.canvas.hasChildNodes()) {
			while (this.canvas.childNodes.length >= 1) {
				this.canvas.removeChild(this.canvas.firstChild);
			}
		}

		// Création du canvas
		this.r = Raphael(this.canvas, this.width, this.height);
		this.textSandbox = this.r.text(this.sandBoxX, this.sandBoxY);

		// Début du traitement
		try {
			this.analyze();
			this.display();
		} catch (e) {
			log.error("Viewer::setRoot", e);
		}
		log.info("View::Fin d'affichage");
	},

	/**
	 * Analyse les données.
	 */
	analyze : function() {
		log.info("View::Analyse du noeud racine");

		var familleParent = [];
		var parents = [];

		// Grands-parents de la vue, côté mari [0] et côté femme [1]. Une personne
		// déjà affichée est copiée pour avoir sa propre boîte.
		var seen = [this.root.husb, this.root.wife].concat(this.root.childs);
		this.grandParents = [this.root.husb, this.root.wife].collect(function(p) {
					if (!p || !this.hasParents(p)) {
						return [];
					}
					var f = p.getValue("familleParent");
					return [f.husb, f.wife].collect(function(gp) {
								if (!gp) {
									return null;
								}
								if (seen.include(gp)) {
									return Object.extend({}, gp);
								}
								seen.push(gp);
								return gp;
							});
				}, this);
		var childs = [];

		var familleParentDimOffset = 0;

		// Si le Père existe
		if (this.root.husb) {
			// Création de la boite pour le père
			parents.push(this.addBox(this.root.husb, "P"));

			if (this.hasParents(this.root.husb)) {
				this.grandParents[0].compact().each(function(gp) {
							familleParent.push(this.addBox(gp, "GP"));
						}, this);
			} else {
				familleParentDimOffset += this.getBlocDimensions(this.root.husb).width + this.boxSpacerWidth;
			}
		}

		if (this.root.wife) {
			parents.push(this.addBox(this.root.wife, "P"));

			if (this.hasParents(this.root.wife)) {
				this.grandParents[1].compact().each(function(gp) {
							familleParent.push(this.addBox(gp, "GP"));
						}, this);
			}
		}

		for (var ic = 0; ic < this.root.childs.length; ic++) {
			childs.push(this.addBox(this.root.childs[ic], "C"));
		}

		// Calcul des Largeur / Hauteur
		{
			this.parentDim = this.getBlocDimensions(parents);
			this.parentDim.width += (parents.length - 1) * this.boxSpacerWidth;

			this.familleParentDim = this.getBlocDimensions(familleParent);
			this.familleParentDim.width += familleParentDimOffset + (familleParent.length - 1)
					* this.boxSpacerWidth;

			this.childsDim = this.getBlocDimensions(childs);
			this.childsDim.width += (childs.length - 1) * this.boxSpacerWidth;
		}
		// FIN ------

		log.debug("View::Détail de la racine :");
		log.debug("&#160;>&#160;" + familleParent.length + " grand parents");
		log.debug("&#160;>&#160;" + parents.length + " parents");
		log.debug("&#160;>&#160;" + childs.length + " enfants");

		var height = this.familleParentDim.height + this.boxSpacerHeight + this.parentDim.height
				+ this.boxSpacerHeight + this.childsDim.height;
		var width = Math.max(this.familleParentDim.width, this.parentDim.width, this.childsDim.width);
		this.r.setSize(this.margin * 2 + width, this.margin * 2 + height);
	},

	/**
	 * Créé une boîte pour une personne dans la sandbox
	 *
	 * @param {Personne} :
	 *          la personne à afficher
	 * @return {Personne} personne
	 */
	addBox : function(p, level) {
		log.debug(function() {
			return "Création de (" + level + ") " + this.createHtmlLink(p);
		}.bind(this));
		p.box = {};

		var isPublic = p.isPublic();
		var sexe = isPublic ? p.getValue("sexe") : null;

		var tree = null;
		if ("GP" == level) {
			tree = "parent.svg";
		} else if ("C" == level && p.getValue("familles") && p.getValue("familles").length > 0) {
			tree = "childs.svg";
		}
		var navigation = null != tree;

		// couleur selon le genre (neutre pour une donnée privée), bordure grise si décédé
		var colors = { "M" : ["#DFEAFB", "#5C86CC"], "F" : ["#FBE2EC", "#CC6A94"] }[sexe] || ["#F4F3EF", "#C4C1B8"];
		var rectAttr = {
			"fill" : colors[0],
			"stroke" : colors[1],
			"stroke-width" : this.boxBorderWidth
		};
		if (p.isDead()) {
			rectAttr.stroke = "#B4B0A6";
		}

		var defaultTxtAttr = {
			"fill" : "#1F2328",
			"font-family" : this.font,
			"font-size" : 14,
			"text-anchor" : "start"
		};
		// Raphaël crée un lien pour tout "title", même null : à n'ajouter que si utile
		if (isPublic) {
			rectAttr.cursor = defaultTxtAttr.cursor = "pointer";
			rectAttr.title = defaultTxtAttr.title = GedcomLang.$.viewer.clickopen;
		}

		var texts = p.getBoxText(defaultTxtAttr, navigation).filter(function(t) {
					return t.txt;
				});
		var d = {
			width : 0,
			height : 0
		};
		texts.each(function(t) {
					var dim = t.dim = this.getTextDimensions(t.txt, t.attrs);
					d.width = Math.max(d.width, dim.width);
					d.height += dim.height + this.textSpacing;
				}, this);
		if (d.height > 0) {
			d.height -= this.textSpacing;
		}

		// | marge | pastille | texte | bouton éventuel | marge |
		var pad = this.textMargin;
		var x0 = this.sandBoxX;
		var y0 = this.sandBoxY;
		var W = pad * 3 + this.avatarSize + Math.max(this.boxMinWidth, d.width)
				+ (navigation ? pad + this.buttonSize : 0);
		var H = pad * 2 + Math.max(this.avatarSize, d.height);

		p.box.rect = this.r.rect(x0, y0, W, H, this.boxRadius).attr(rectAttr);

		p.box.open = this.r.image("resources/" + GedcomToolbox.getSexeImage(sexe), x0 + pad,
				y0 + (H - this.avatarSize) / 2, this.avatarSize, this.avatarSize);
		if (isPublic) {
			p.box.open.attr({
						"title" : GedcomLang.$.viewer.clickopen,
						"cursor" : "pointer"
					});
		}

		if (navigation) {
			p.box.tree = this.r.image("resources/" + tree, x0 + W - pad - this.buttonSize,
					y0 + (H - this.buttonSize) / 2, this.buttonSize, this.buttonSize).attr({
						"title" : GedcomLang.$.viewer.clicknavigate,
						"cursor" : "pointer"
					});
			p.box.tree.node.onclick = function() {
				this.setRoot(p);
			}.bind(this);
		}

		var textY = y0 + (H - d.height) / 2;
		texts.each(function(t) {
					p.box["txt_" + t.key] = this.r.text(x0 + pad * 2 + this.avatarSize,
							textY + t.dim.height / 2, t.txt).attr(t.attrs);
					textY += t.dim.height + this.textSpacing;
				}, this);

		// Clic sur la carte : fiche détaillée ; double-clic : recentrer l'arbre
		$H(p.box).each(function(pair) {
					if (pair.key == "tree") {
						return;
					}
					pair.value.node.onclick = function() {
						this.openDetail(p);
					}.bind(this);
					if (navigation) {
						pair.value.node.ondblclick = function() {
							this.setRoot(p);
						}.bind(this);
					}
				}, this);

		return p;
	},

	/**
	 * Affiche l'arbre
	 */
	display : function() {
		log.info("View::Affichage de l'arbre");
		try {

			var yOffset = 0;
			// Cas des parents avec parents
			{
				var xOffsetFamilleParent = (this.r.width - this.familleParentDim.width) / 2;
				var yOffsetFamilleParent = 0;
				var yOffsetParent = 0;
				[this.root.husb, this.root.wife].each(function(p, side) {
							if (p) {
								if (this.hasParents(p)) {

									// Positionnement du GP
									var gp;
									var o = this.grandParents[side][0];
									if (o) {
										gp = this.placeBox(o, xOffsetFamilleParent, 0);
										xOffsetFamilleParent += this.getBlocDimensions(gp).width + this.boxSpacerWidth;
										yOffsetFamilleParent = Math.max(yOffsetFamilleParent, this.getBlocDimensions(gp).height);
									}

									// Positionnement de la GM
									var gm;
									var o = this.grandParents[side][1];
									if (o) {
										gm = this.placeBox(o, xOffsetFamilleParent, 0);
										xOffsetFamilleParent += this.getBlocDimensions(gm).width + this.boxSpacerWidth;
										yOffsetFamilleParent = Math.max(yOffsetFamilleParent, this.getBlocDimensions(gm).height);
									}

									// Positionnement du Fils
									this.placeBox(p, this.getParentX(p, this.grandParents[side]), this.boxSpacerHeight + this.familleParentDim.height);
									yOffsetParent = Math.max(yOffsetParent, this.getBlocDimensions(p).height);

									if (gp) {
										this.link(gp, p);
									}
									if (gm) {
										this.link(gm, p);
									}
								} else {
									xOffsetFamilleParent += this.getBlocDimensions(p).width + this.boxSpacerWidth;
								}
							}
						}, this);
				if (yOffsetFamilleParent > 0) {
					yOffsetFamilleParent += this.boxSpacerHeight;
				}
				yOffset += yOffsetFamilleParent;
			}

			// Cas d'un parent seul, sans parents
			{
				var parents = [this.root.husb, this.root.wife].filter(function(p) { return p; });
				if (parents.length == 1 && !this.hasParents(parents[0])) {
					this.placeBox(parents[0], this.margin, yOffset);
					yOffsetParent = this.getBlocDimensions(parents[0]).height;
				}
			}

			// Cas des parents sans parents
			{
				if ((this.root.wife && !this.hasParents(this.root.wife))
						&& (this.root.husb && !this.hasParents(this.root.husb))) {

					var xOffsetParent = this.margin;

					var p = this.placeBox(this.root.husb, xOffsetParent, yOffset);
					xOffsetParent += this.getBlocDimensions(p).width + this.boxSpacerWidth;
					yOffsetParent = Math.max(yOffsetParent, this.getBlocDimensions(p).height);

					var m = this.placeBox(this.root.wife, xOffsetParent, yOffset);
					yOffsetParent = Math.max(yOffsetParent, this.getBlocDimensions(m).height);
				}
			}

			// Cas du mari sans parents
			{
				if ((this.root.husb && !this.hasParents(this.root.husb))
						&& (this.root.wife && this.hasParents(this.root.wife))) {
					var offset = this.getBlocPosition(this.root.wife).x - this.boxSpacerWidth
							- this.getBlocDimensions(this.root.husb).width;

					this.placeBox(this.root.husb, offset, this.getBlocPosition(this.root.wife).y - this.margin);
				}
			}

			// Cas de la femme sans parents
			{
				if ((this.root.husb && this.hasParents(this.root.husb))
						&& (this.root.wife && !this.hasParents(this.root.wife))) {

					var offset = this.getBlocPosition(this.root.husb).x + this.getBlocDimensions(this.root.husb).width
							+ this.boxSpacerWidth;

					this.placeBox(this.root.wife, offset, this.getBlocPosition(this.root.husb).y - this.margin);
				}
			}

			// Affichage du lien entre parents
			if (this.root.husb && this.root.wife) {
				this.link(this.root.husb, this.root.wife);
			}

			if (yOffsetParent > 0) {
				yOffsetParent += this.boxSpacerHeight;
			}
			yOffset += yOffsetParent;

			// Affichage des enfants
			if (this.root.childs.length > 0) {

				// Positionnement des enfants
				var xOffsetChilds = this.margin;
				for (var ic = 0; ic < this.root.childs.length; ic++) {
					var o = this.placeBox(this.root.childs[ic], xOffsetChilds, yOffset);
					xOffsetChilds += this.getBlocDimensions(o).width
							+ (ic < (this.root.childs.length - 1) ? this.boxSpacerWidth : 0);
				}

				// Alignement avec les parents
				var px = 0;
				if (this.root.husb && this.root.wife) {
					px = (this.getBlocPosition(this.root.husb).x + this.getBlocPosition(this.root.wife).x + this
							.getBlocDimensions(this.root.husb).width)
							/ 2;
				} else if (this.root.husb) {
					px = this.getBlocPosition(this.root.husb).x + this.getBlocDimensions(this.root.husb).width / 2;
				} else if (this.root.wife) {
					px = this.getBlocPosition(this.root.wife).x + this.getBlocDimensions(this.root.wife).width / 2;
				}

				var xTranslate = Math.max(0, (px - (this.margin + xOffsetChilds) / 2));
				for (var ic = 0; ic < this.root.childs.length; ic++) {
					$H(this.root.childs[ic].box).each(function(pair) {
								pair.value.translate(xTranslate, 0);
							}, this);
				}

				// Ajout des lients
				for (var ic = 0; ic < this.root.childs.length; ic++) {
					this.link(this.root.childs[ic], [this.root.wife, this.root.husb]);
				}
			}

			// Vérification de la largeur
			var shown = this.grandParents.flatten().concat(this.root.husb, this.root.wife, this.root.childs)
					.compact();
			var minX = this.margin;
			var maxX = 0;
			var maxY = 0;
			shown.each(function(o) {
						var box = o.box.rect.getBBox();
						minX = Math.min(minX, box.x);
						maxX = Math.max(maxX, box.x + box.width);
						maxY = Math.max(maxY, box.y + box.height);
					});
			if (minX < this.margin) {
				for (var el = this.r.bottom; el; el = el.next) {
					el.translate(this.margin - minX, 0);
				}
				maxX += this.margin - minX;
			}
			maxX += this.margin;
			maxY += this.margin;

			this.r.setSize(maxX, maxY);
		} catch (e) {
			log.error("Viewer::display", e);
		}
	},

	/** La famille d'origine a-t-elle au moins un parent connu ? */
	hasParents : function(p) {
		var f = p.getValue("familleParent");
		return !!(f && (f.husb || f.wife));
	},

	/**
	 * Positionne le bloc d'une personne
	 *
	 * @param {Personne} :
	 *          personne à positionner
	 * @param {Long} :
	 *          offset en X par rapport à l'origine
	 * @param {Long} :
	 *          offset en Y par rapport à l'origine
	 * @return {Personne} p
	 */
	placeBox : function(p, oX, oY) {
		log.debug(function() {
			return "&#160;>&#160;Positionnement de " + this.createHtmlLink(p);
		}.bind(this));
		var hiddenOffsetX = -this.sandBoxX;
		var hiddenOffsetY = -this.sandBoxY;

		$H(p.box).each(function(pair) {
					pair.value.translate(hiddenOffsetX + oX, this.margin + hiddenOffsetY + oY);
				}, this);

		return p;
	},

	/**
	 * Affiche le lien entre deux personnes
	 *
	 * @param {Personne} :
	 *          personne source
	 * @param {Personne,Personne[]} :
	 *          personne(s) destination.
	 * @return {Element} ligne tracée
	 */
	link : function(s, d) {
		log.debug(function() {
			return "&#160;>&#160;Création d'un lien depuis " + this.createHtmlLink(s);
		}.bind(this));
		var p = [];

		var attrs = {
			stroke : this.linkColor,
			"stroke-width" : 2,
			"stroke-opacity" : 1,
			"arrow-end" : this.arrow ? "classic" : "none",
			"arrow-start" : this.arrow ? "classic" : "none"
		};

		if (Object.isArray(d)) {
			d = d.compact();
			if (0 == d.length) {
				return null;
			}
			if (1 == d.length) {
				d = d[0];
			}
		}

		if (!Object.isArray(d)) {
			// Same level
			if (this.getBlocPosition(s).y == this.getBlocPosition(d).y) {
				if (this.getBlocPosition(s).x > this.getBlocPosition(d).x) {
					var t = s;
					s = d;
					d = t;
				}

				// Recherche d

				attrs["stroke-width"] = 1;

				var ys = [0];
				if (this.root.marr) {
					ys.push(-(attrs['stroke-width'] + 2));
				}

				ys.each(function(offsetY) {
					p.push("M" + this.getBlocPosition(s).x + "," + (this.getBlocPosition(s).y + offsetY));
					p.push("m" + (this.boxBorderWidth / 2) + ",0");
					p.push("m" + this.getBlocDimensions(s).width + ","
							+ (Math.min(this.getBlocDimensions(s).height, this.getBlocDimensions(d).height) / 2));
					p
							.push("l"
									+ (this.getBlocPosition(d).x - this.getBlocPosition(s).x - this.getBlocDimensions(s).width - this.boxBorderWidth)
									+ ",0");
				}, this);

				delete attrs['arrow-end'];
				delete attrs['arrow-start'];

				// Père fils
			} else {
				if (this.getBlocPosition(s).y > this.getBlocPosition(d).y) {
					var t = s;
					s = d;
					d = t;
				}
				p.push("M" + this.getBlocPosition(s).x + "," + this.getBlocPosition(s).y);
				p.push("m" + (this.getBlocDimensions(s).width / 2) + "," + this.getBlocDimensions(s).height);
				p.push("m0," + (this.boxBorderWidth / 2));
				p.push("l0," + (this.boxSpacerHeight / 2));
				p
						.push("l0,"
								+ (this.getBlocPosition(d).y - this.getBlocPosition(s).y - this.getBlocDimensions(s).height - this.boxSpacerHeight));
				p.push("L" + ((this.getBlocPosition(d).x + this.getBlocDimensions(d).width / 2)) + ","
						+ (this.getBlocPosition(d).y - this.boxSpacerHeight / 2 + (this.boxBorderWidth / 2)));
				p.push("l0," + (this.boxSpacerHeight / 2 - this.boxBorderWidth / 2));

				delete attrs['arrow-start'];
			}
		} else {
			// Cas des parents
			if (this.getBlocPosition(d[0]).x > this.getBlocPosition(d[1]).x) {
				d.reverse();
			}
			var midx = this.getBlocPosition(d[1]).x
					- (this.getBlocPosition(d[1]).x - this.getBlocPosition(d[0]).x - this.getBlocDimensions(d[0]).width)
					/ 2;
			var midy = this.getBlocPosition(d[0]).y
					+ Math.min(this.getBlocDimensions(d[0]).height, this.getBlocDimensions(d[1]).height) / 2;

			p.push("M" + this.getBlocPosition(s).x + "," + this.getBlocPosition(s).y);
			p.push("m0,-" + (this.boxBorderWidth / 2));
			p.push("m" + (this.getBlocDimensions(s).width / 2) + ",0");
			p.push("l0,-" + (this.boxSpacerHeight / 2));
			p.push("L" + midx + ","
					+ (this.getBlocPosition(s).y - (this.boxSpacerHeight / 2) - (this.boxBorderWidth / 2)));
			p.push("L" + midx + "," + midy);

			delete attrs['arrow-end'];
		}

		if (0 == p.length) {
			return null;
		}

		return this.r.path(p.join("")).attr(attrs);
	},

	/**
	 * Retourne les dimensions en largeur et hauteur d'un texte
	 *
	 * @param {String} :
	 *          texte à écrire
	 * @return {width:'', height:''}
	 */
	getTextDimensions : function(text, attr) {
		if (null == text) {
			return {
				width : 0,
				height : 0
			};
		}
		this.textSandbox.attr(Object.extend({
					'text-anchor' : 'start',
					'font-weight' : 'normal',
					'text' : text
				}, (attr || {})));
		var box = this.textSandbox.getBBox();
		return {
			width : box.width,
			height : box.height
		};
	},

	/**
	 * Calcule la place occupée par pour un groupe de personnes.
	 *
	 * @param {Personne /
	 *          Personne[]} : personne ou tableau de personne
	 * @return { width : '', height : ''}
	 */
	getBlocDimensions : function(a) {
		a = Object.isArray(a) ? a : [a];
		return {
			width : $A(a).sum(function(p) {
						return p.box.rect.getBBox().width;
					}, this),

			height : $A(a).max(function(p) {
						return p.box.rect.getBBox().height;
					})
		};
	},

	/**
	 * Retour la position d'une personne
	 *
	 * @param {Personne} :
	 *          personne
	 * @return {x:'', y:''}
	 */
	getBlocPosition : function(p) {
		return {
			x : p.box.rect.getBBox().x,
			y : p.box.rect.getBBox().y
		};
	},

	/**
	 * Calcule la position en X d'une personne par rapport à ses deux parents
	 *
	 * @param {Personne} :
	 *          personne
	 * @return {Long} position en x
	 */
	getParentX : function(p, grandParents) {
		var gp = grandParents[0];
		var gm = grandParents[1];
		var width = this.getBlocDimensions(p).width;

		if (gp && gm) {
			// Aligment sur le milieu de l'espace entre les des deux parents
			return (this.getBlocPosition(gp).x + this.getBlocPosition(gm).x + this.getBlocDimensions(gp).width - width)
					/ 2;
		}
		// Alignement sur le seul grand-parent connu
		var o = gp || gm;
		return this.getBlocPosition(o).x + (this.getBlocDimensions(o).width - width) / 2;
	},

	openDetail : function(p) {
		if (!p.isPublic()) {
			return;
		}

		log.debug(function() {
			return "Affichage de " + this.createHtmlLink(p);
		}.bind(this));

		p.loadPlugins(p.data, false);

		this.content.update("<table>" + GedcomPlugins.getPlugins().collect(function(plugin) {
					var v = plugin.writer(p, this);
					if (v) {
						return "<tr><th>" + plugin.name + "</th><td>" + v + "</td></tr>";
					} else {
						return "";
					}
				}, this).join("") + "</table>");

		this.detail.show();
		window.history.replaceState({ detail : p.id }, "");
	},

	closeDetail : function() {
		this.detail.hide();
		window.history.replaceState(null, "");
	},

	createHtmlLink : function(p, f) {
		if (null == p) {
			return null;
		}
		// onclick et non href="javascript:" (qui décoderait les %xx de l'identifiant)
		var id = String(f ? f.id : p.id).replace(/\\/g, "\\\\").replace(/'/g, "\\'");
		return '<a href="#" onclick="GedcomToolbox.show(\'' + GedcomToolbox.escape(id) + '\'); return false;">'
				+ "<img src='resources/" + GedcomToolbox.getSexeImage(p.getValue("sexe")) + "'/>" + " "
				+ GedcomToolbox.escape(p.getDisplayName(GedcomLang.$.viewer.multipleNameSeparator)) + '</a>';
	}

};